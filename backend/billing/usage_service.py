"""
Motor de apuração e consolidação de cobrança híbrida (Mensalidade Fixa + Pedidos PAP
por Faixas + Taxa GROSS por Venda Instalada).

Regras de isolamento, performance e segurança:
- Usa sempre ``Venda.all_objects.filter(empresa_id=..., ativo=True)`` e
  ``StatusCRM.all_objects.filter(empresa_id=..., tipo='Esteira')`` para funcionar com
  segurança em webhooks (sem tenant no contexto), no Control Plane (``/api/platform/``)
  e na área do cliente (``/api/billing/``), sem risco de contaminação com a Matriz ou
  vazamento cross-tenant.
- Todos os cálculos monetários usam exclusivamente ``Decimal`` com ``ROUND_HALF_UP``.
- Fail-safe: se ``assinatura.inicio_cobranca_variavel`` estiver vazio, retorna 0 vendas
  elegíveis para jamais cobrar base legada retroativamente.
- Critério de ``PEDIDO_PAP``: venda ativa com ``pedido_pap`` não vazio OU
  ``ordem_servico`` não vazia (após TRIM), data efetiva (``data_pedido`` ou, quando nula,
  ``data_criacao``) no intervalo ``[marco, ate]``, e trava única em SQL via ``~Exists``
  sobre ``ConsumoVendaFaturada(empresa, venda_id, 'PEDIDO_PAP')``.
- Performance: na prévia (``simular_consumo_atual``), todas as contagens e o bloco de
  diagnóstico rodam no banco com ``Count(..., filter=...)`` + ``~Exists`` + filtros de
  data amigáveis aos índices compostos ``(empresa, ativo, data_pedido)``,
  ``(empresa, ativo, data_criacao)`` e ``(empresa, ativo, data_instalacao)``; somente a
  amostra visual da tabela usa ``.values(...)[:limite_amostra]``. Já na consolidação de
  fatura (``consolidar_consumo_na_fatura``), 100% das vendas elegíveis são buscadas via
  ``.values(...)`` (sem limite de amostra) para gravação completa em ``ConsumoVendaFaturada``.
"""
import unicodedata
from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any

from django.db import transaction
from django.db.models import Count, Exists, OuterRef, Q, Value
from django.db.models.functions import Coalesce, Trim
from django.utils import timezone

from crm_app.models import StatusCRM, Venda

from .models import Assinatura, ConsumoVendaFaturada, FaturaSaaS, Plano

STATUS_INSTALADA_VALIDOS = frozenset({'instalada', 'instalado'})

FAIXAS_PADRAO_SIMULADOR = [
    {'ate': 99, 'valor_unitario': '0.70'},
    {'ate': 199, 'valor_unitario': '0.60'},
    {'ate': 299, 'valor_unitario': '0.50'},
    {'ate': 399, 'valor_unitario': '0.40'},
    {'ate': 499, 'valor_unitario': '0.30'},
    {'ate': None, 'valor_unitario': '0.20'},
]


def _quantize_brl(valor: Decimal) -> Decimal:
    return valor.quantize(Decimal('0.01'), rounding=ROUND_HALF_UP)


def _formatar_brl_simples(valor: Decimal) -> str:
    return f'{_quantize_brl(valor):.2f}'.replace('.', ',')


def _normalizar_nome_status(nome: str | None) -> str:
    texto = ' '.join((nome or '').strip().lower().split())
    sem_acento = ''.join(
        ch for ch in unicodedata.normalize('NFKD', texto) if not unicodedata.combining(ch)
    )
    return sem_acento


def _identificador_pedido(pedido_pap: str | None, ordem_servico: str | None) -> str:
    pap = (pedido_pap or '').strip()
    if pap:
        return pap
    return (ordem_servico or '').strip()


def validar_faixas_pedido_pap(faixas: Any) -> list[dict[str, Any]]:
    """
    Valida e normaliza a lista de faixas de cobrança por Pedido PAP.

    Exige:
    - Lista não vazia de objetos ``{"ate": int|None, "valor_unitario": Decimal/str}``.
    - Valores unitários >= 0.
    - Limites ``ate`` estritamente crescentes (inteiros >= 1).
    - Última faixa obrigatoriamente aberta (``ate: null``) e nenhuma outra faixa aberta.
    """
    if not isinstance(faixas, list) or len(faixas) == 0:
        raise ValueError('Informe ao menos uma faixa de cobrança por Pedido PAP.')

    normalizadas: list[dict[str, Any]] = []
    ultimo_limite = 0

    for idx, item in enumerate(faixas):
        if not isinstance(item, dict):
            raise ValueError(f'A faixa #{idx + 1} deve ser um objeto com "ate" e "valor_unitario".')

        eh_ultima = idx == len(faixas) - 1
        ate_raw = item.get('ate', None)

        if eh_ultima:
            if ate_raw is not None and str(ate_raw).strip() != '':
                raise ValueError('A última faixa de pedidos deve ser aberta ("ate": null).')
            ate_val = None
        else:
            if ate_raw is None or isinstance(ate_raw, bool):
                raise ValueError(
                    f'A faixa #{idx + 1} precisa ter um limite numérico "ate" (somente a última pode ser aberta).'
                )
            try:
                ate_val = int(ate_raw)
            except (TypeError, ValueError) as exc:
                raise ValueError(f'Limite "ate" inválido na faixa #{idx + 1}.') from exc
            if ate_val < 1:
                raise ValueError(f'O limite "ate" na faixa #{idx + 1} deve ser maior ou igual a 1.')
            if ate_val <= ultimo_limite:
                raise ValueError(
                    f'As faixas devem estar em ordem estritamente crescente (faixa #{idx + 1}: {ate_val} <= {ultimo_limite}).'
                )
            ultimo_limite = ate_val

        valor_raw = item.get('valor_unitario')
        if valor_raw is None or isinstance(valor_raw, bool) or str(valor_raw).strip() == '':
            raise ValueError(f'Informe o "valor_unitario" na faixa #{idx + 1}.')
        try:
            valor_dec = Decimal(str(valor_raw).replace(',', '.').strip())
        except (InvalidOperation, TypeError, ValueError) as exc:
            raise ValueError(f'"valor_unitario" inválido na faixa #{idx + 1}.') from exc
        if valor_dec < Decimal('0.00'):
            raise ValueError(f'"valor_unitario" na faixa #{idx + 1} não pode ser negativo.')

        normalizadas.append(
            {
                'ate': ate_val,
                'valor_unitario': f'{_quantize_brl(valor_dec):.2f}',
            }
        )

    return normalizadas


def calcular_valor_faixas(
    quantidade: int,
    faixas: list[dict[str, Any]],
    modo: str = Plano.ModoFaixaPedido.GRADUADO,
) -> dict[str, Any]:
    """
    Função pura que calcula o valor total e o detalhamento por faixa em ``Decimal``.

    - ``GRADUADO``: progressivo faixa a faixa (ex.: 1–99 a R$ 0,70; 100–199 a R$ 0,60...).
    - ``VOLUME``: aplica o ``valor_unitario`` da faixa correspondente ao volume total.
    """
    modo_norm = (modo or Plano.ModoFaixaPedido.GRADUADO).upper()
    if modo_norm not in (Plano.ModoFaixaPedido.GRADUADO, Plano.ModoFaixaPedido.VOLUME):
        raise ValueError(f'Modo de faixa inválido: {modo}')

    qtd = max(0, int(quantidade or 0))
    if qtd == 0 or not faixas:
        return {
            'modo': modo_norm,
            'quantidade': qtd,
            'total': Decimal('0.00'),
            'faixas': [],
        }

    faixas_norm = validar_faixas_pedido_pap(faixas)

    if modo_norm == Plano.ModoFaixaPedido.VOLUME:
        limite_anterior = 0
        faixa_escolhida = faixas_norm[-1]
        de_escolhido = 1
        for faixa in faixas_norm:
            ate = faixa['ate']
            if ate is None or qtd <= ate:
                faixa_escolhida = faixa
                de_escolhido = limite_anterior + 1
                break
            limite_anterior = ate

        unit = Decimal(faixa_escolhida['valor_unitario'])
        total = _quantize_brl(Decimal(qtd) * unit)
        return {
            'modo': modo_norm,
            'quantidade': qtd,
            'total': total,
            'faixas': [
                {
                    'de': de_escolhido,
                    'ate': faixa_escolhida['ate'],
                    'quantidade': qtd,
                    'valor_unitario': unit,
                    'subtotal': total,
                }
            ],
        }

    # Modo GRADUADO (progressivo)
    restante = qtd
    limite_anterior = 0
    total = Decimal('0.00')
    detalhamento: list[dict[str, Any]] = []

    for faixa in faixas_norm:
        if restante <= 0:
            break
        ate = faixa['ate']
        unit = Decimal(faixa['valor_unitario'])
        de = limite_anterior + 1

        if ate is None:
            qtd_faixa = restante
        else:
            capacidade = ate - limite_anterior
            qtd_faixa = min(restante, capacidade)
            limite_anterior = ate

        if qtd_faixa <= 0:
            continue

        subtotal = _quantize_brl(Decimal(qtd_faixa) * unit)
        total += subtotal
        detalhamento.append(
            {
                'de': de,
                'ate': ate,
                'quantidade': qtd_faixa,
                'valor_unitario': unit,
                'subtotal': subtotal,
            }
        )
        restante -= qtd_faixa

    return {
        'modo': modo_norm,
        'quantidade': qtd,
        'total': _quantize_brl(total),
        'faixas': detalhamento,
    }


def _serializar_detalhamento_faixas(faixas: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            'de': item['de'],
            'ate': item['ate'],
            'quantidade': item['quantidade'],
            'valor_unitario': f'{_quantize_brl(Decimal(str(item["valor_unitario"]))):.2f}',
            'subtotal': f'{_quantize_brl(Decimal(str(item["subtotal"]))):.2f}',
        }
        for item in faixas
    ]


# ---------------------------------------------------------------------------
# Helpers SQL index-friendly (sem Coalesce no WHERE e sem loops Python em Venda)
# ---------------------------------------------------------------------------


def _obter_ids_status_instalada(empresa_id: int) -> list[int]:
    """
    Resolve os IDs de ``StatusCRM`` (``tipo='Esteira'``) cujo nome normalizado
    (sem acento, minúsculo e sem espaços extras) seja ``instalada`` ou ``instalado``.
    """
    rows = StatusCRM.all_objects.filter(
        empresa_id=empresa_id,
        tipo='Esteira',
    ).values_list('id', 'nome')
    return [
        status_id
        for status_id, nome in rows
        if _normalizar_nome_status(nome) in STATUS_INSTALADA_VALIDOS
    ]


def _anotar_identificadores_limpos(qs):
    return qs.annotate(
        _pedido_pap_limpo=Trim(Coalesce('pedido_pap', Value(''))),
        _ordem_servico_limpa=Trim(Coalesce('ordem_servico', Value(''))),
    )


def _q_tem_pedido_pap() -> Q:
    return Q(pedido_pap__isnull=False) & ~Q(pedido_pap='') & ~Q(_pedido_pap_limpo='')


def _q_tem_ordem_servico() -> Q:
    return Q(ordem_servico__isnull=False) & ~Q(ordem_servico='') & ~Q(_ordem_servico_limpa='')


def _q_tem_identificador_pedido() -> Q:
    return _q_tem_pedido_pap() | _q_tem_ordem_servico()


def _q_data_pedido_entre(inicio: datetime, fim: datetime) -> Q:
    """
    Equivalente a ``inicio <= Coalesce(data_pedido, data_criacao) <= fim``,
    preservando uso dos índices compostos ``(empresa, ativo, data_pedido)`` e
    ``(empresa, ativo, data_criacao)``.
    """
    return (
        Q(data_pedido__gte=inicio, data_pedido__lte=fim)
        | Q(data_pedido__isnull=True, data_criacao__gte=inicio, data_criacao__lte=fim)
    )


def _q_data_pedido_menor_que(limite: datetime) -> Q:
    """Equivalente indexável a ``Coalesce(data_pedido, data_criacao) < limite``."""
    return (
        Q(data_pedido__lt=limite)
        | Q(data_pedido__isnull=True, data_criacao__lt=limite)
    )


def _q_nao_faturada(empresa_id: int, tipo_evento: str) -> Q:
    """Anti-join em SQL aproveitando ``uniq_billing_consumo_empresa_venda_tipo``."""
    return ~Exists(
        ConsumoVendaFaturada.objects.filter(
            empresa_id=empresa_id,
            tipo_evento=tipo_evento,
            venda_id=OuterRef('pk'),
        )
    )


def _qs_pedidos_elegiveis(
    empresa_id: int,
    *,
    marco: datetime,
    ate: datetime,
):
    return (
        _anotar_identificadores_limpos(
            Venda.all_objects.filter(empresa_id=empresa_id, ativo=True)
        )
        .filter(_q_data_pedido_entre(marco, ate))
        .filter(_q_tem_identificador_pedido())
        .filter(_q_nao_faturada(empresa_id, ConsumoVendaFaturada.TipoEvento.PEDIDO_PAP))
    )


def _qs_instaladas_elegiveis(
    empresa_id: int,
    *,
    marco: datetime,
    ate: datetime,
    status_instalada_ids: list[int],
):
    if not status_instalada_ids:
        return Venda.all_objects.none()
    marco_data = timezone.localtime(marco).date()
    ate_data = timezone.localtime(ate).date()
    return (
        Venda.all_objects.filter(
            empresa_id=empresa_id,
            ativo=True,
            status_esteira_id__in=status_instalada_ids,
            data_instalacao__gte=marco_data,
            data_instalacao__lte=ate_data,
        )
        .filter(_q_nao_faturada(empresa_id, ConsumoVendaFaturada.TipoEvento.VENDA_INSTALADA))
    )


def _buscar_vendas_elegiveis_completas(
    assinatura: Assinatura,
    *,
    ate: datetime,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """
    Busca 100% das vendas elegíveis (SEM limite de amostra) para consolidação de fatura
    em ``consolidar_consumo_na_fatura()``. Usa ``status_esteira_id__in``, ``~Exists`` e
    ``.values(...)`` leve sem hidratar instâncias ``Venda``.

    Trava de segurança: se ``inicio_cobranca_variavel`` estiver vazio, retorna listas vazias.
    """
    marco = assinatura.inicio_cobranca_variavel
    if marco is None:
        return [], []

    empresa_id = assinatura.empresa_id
    status_instalada_ids = _obter_ids_status_instalada(empresa_id)

    pedidos_rows = (
        _qs_pedidos_elegiveis(empresa_id, marco=marco, ate=ate)
        .order_by('data_pedido', 'data_criacao', 'id')
        .values('id', 'pedido_pap', 'ordem_servico', 'data_pedido', 'data_criacao', 'status_esteira__nome')
    )
    pedidos_elegiveis: list[dict[str, Any]] = []
    for row in pedidos_rows:
        identificador = _identificador_pedido(row['pedido_pap'], row['ordem_servico'])
        if not identificador:
            continue
        pedidos_elegiveis.append(
            {
                'venda_id': row['id'],
                'pedido_pap': identificador,
                'pedido_pap_bruto': (row['pedido_pap'] or '').strip(),
                'ordem_servico': (row['ordem_servico'] or '').strip(),
                'data_referencia': row['data_pedido'] or row['data_criacao'],
                'status_esteira': (row['status_esteira__nome'] or '').strip(),
            }
        )

    instaladas_elegiveis: list[dict[str, Any]] = []
    if status_instalada_ids:
        instaladas_rows = (
            _qs_instaladas_elegiveis(
                empresa_id,
                marco=marco,
                ate=ate,
                status_instalada_ids=status_instalada_ids,
            )
            .order_by('data_instalacao', 'id')
            .values('id', 'pedido_pap', 'ordem_servico', 'data_instalacao', 'status_esteira__nome')
        )
        for row in instaladas_rows:
            identificador = _identificador_pedido(row['pedido_pap'], row['ordem_servico'])
            instaladas_elegiveis.append(
                {
                    'venda_id': row['id'],
                    'pedido_pap': identificador,
                    'pedido_pap_bruto': (row['pedido_pap'] or '').strip(),
                    'ordem_servico': (row['ordem_servico'] or '').strip(),
                    'data_instalacao': row['data_instalacao'],
                    'status_esteira': (row['status_esteira__nome'] or '').strip(),
                }
            )

    return pedidos_elegiveis, instaladas_elegiveis


def _contar_ja_faturados(empresa_id: int) -> tuple[int, int]:
    """Conta em uma única query quantas vendas já foram faturadas por tipo de evento."""
    contagens = dict(
        ConsumoVendaFaturada.objects.filter(empresa_id=empresa_id)
        .values_list('tipo_evento')
        .annotate(total=Count('id'))
    )
    return (
        int(contagens.get(ConsumoVendaFaturada.TipoEvento.PEDIDO_PAP, 0)),
        int(contagens.get(ConsumoVendaFaturada.TipoEvento.VENDA_INSTALADA, 0)),
    )


def _apurar_contagens_e_diagnostico_sql(
    assinatura: Assinatura,
    *,
    ate: datetime,
    status_instalada_ids: list[int],
    incluir_diagnostico: bool,
) -> tuple[int, int, dict[str, Any] | None]:
    """
    Executa a apuração das quantidades elegíveis e (quando solicitado) do bloco de
    diagnóstico diretamente no SQL:

    1. Contagem de elegíveis (``qtd_pedidos``, ``qtd_instaladas``) restrita no ``WHERE``
       à janela ``[marco, ate]`` — aproveita diretamente os índices compostos multi-tenant
       ``(empresa, ativo, data_pedido)``, ``(empresa, ativo, data_criacao)`` e
       ``(empresa, ativo, data_instalacao)`` e executa ``~Exists`` apenas nas linhas do ciclo.
    2. Quando ``incluir_diagnostico=True``, roda um segundo ``aggregate()`` leve sem
       ``JOIN`` nem subconsulta correlacionada ``EXISTS`` para os indicadores históricos.
    """
    empresa_id = assinatura.empresa_id
    marco = assinatura.inicio_cobranca_variavel
    cobra_por_uso = bool(assinatura.plano.cobra_por_uso)
    ate_local = timezone.localtime(ate)
    ate_data = ate_local.date()

    # Fast-path: sem cobrança variável e sem diagnóstico -> 0 queries em Venda.
    if (not cobra_por_uso or marco is None) and not incluir_diagnostico:
        return 0, 0, None

    q_pap = _q_tem_pedido_pap()
    q_os = _q_tem_ordem_servico()
    q_ident = q_pap | q_os

    if status_instalada_ids:
        q_instalada_valida = Q(
            status_esteira_id__in=status_instalada_ids,
            data_instalacao__isnull=False,
        )
    else:
        q_instalada_valida = Q(pk__in=[])

    marco_data = timezone.localtime(marco).date() if marco is not None else None
    qtd_pedidos = 0
    qtd_instaladas = 0

    # 1) Query cirúrgica da janela do ciclo (index-friendly + ~Exists apenas nas linhas do ciclo)
    if cobra_por_uso and marco is not None and marco_data is not None:
        q_nao_fat_pap = _q_nao_faturada(empresa_id, ConsumoVendaFaturada.TipoEvento.PEDIDO_PAP)
        q_nao_fat_inst = _q_nao_faturada(empresa_id, ConsumoVendaFaturada.TipoEvento.VENDA_INSTALADA)

        filtro_janela = _q_data_pedido_entre(marco, ate)
        agregacoes_ciclo: dict[str, Any] = {
            'qtd_pedidos_elegiveis': Count(
                'id',
                filter=_q_data_pedido_entre(marco, ate) & q_ident & q_nao_fat_pap,
            ),
        }
        if status_instalada_ids:
            q_inst_janela = Q(
                status_esteira_id__in=status_instalada_ids,
                data_instalacao__gte=marco_data,
                data_instalacao__lte=ate_data,
            )
            filtro_janela = filtro_janela | q_inst_janela
            agregacoes_ciclo['qtd_instaladas_elegiveis'] = Count(
                'id',
                filter=q_inst_janela & q_nao_fat_inst,
            )

        agg_ciclo = (
            _anotar_identificadores_limpos(
                Venda.all_objects.filter(empresa_id=empresa_id, ativo=True).filter(filtro_janela)
            )
            .aggregate(**agregacoes_ciclo)
        )
        qtd_pedidos = int(agg_ciclo.get('qtd_pedidos_elegiveis') or 0)
        qtd_instaladas = int(agg_ciclo.get('qtd_instaladas_elegiveis') or 0)

    if not incluir_diagnostico:
        return qtd_pedidos, qtd_instaladas, None

    # 2) Diagnóstico histórico puro (1 único aggregate sem JOIN e sem EXISTS correlacionado)
    inicio_mes_local = ate_local.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    inicio_mes_data = inicio_mes_local.date()
    q_mes_atual = _q_data_pedido_entre(inicio_mes_local, ate)

    agregacoes_diag: dict[str, Any] = {
        'total_vendas_ativas': Count('id'),
        'vendas_com_identificador_pedido_total': Count('id', filter=q_ident),
        'vendas_com_pedido_pap_total': Count('id', filter=q_pap),
        'vendas_com_ordem_servico_total': Count('id', filter=q_os),
        'vendas_instaladas_status_valido_total': Count('id', filter=q_instalada_valida),
        'vendas_criadas_mes_atual': Count('id', filter=q_mes_atual),
        'vendas_mes_com_identificador': Count('id', filter=q_mes_atual & q_ident),
    }
    if marco is not None and marco_data is not None:
        q_antes_corte_ped = _q_data_pedido_menor_que(marco)
        agregacoes_diag.update(
            {
                'pedidos_pap_antes_do_corte': Count('id', filter=q_ident & q_antes_corte_ped),
                'instaladas_antes_do_corte': Count(
                    'id',
                    filter=q_instalada_valida & Q(data_instalacao__lt=marco_data),
                ),
                'pedidos_mes_antes_do_corte': Count(
                    'id',
                    filter=q_mes_atual & q_ident & q_antes_corte_ped,
                ),
                'instaladas_mes_antes_do_corte': Count(
                    'id',
                    filter=(
                        q_instalada_valida
                        & Q(
                            data_instalacao__gte=inicio_mes_data,
                            data_instalacao__lte=ate_data,
                            data_instalacao__lt=marco_data,
                        )
                    ),
                ),
            }
        )
    else:
        agregacoes_diag['instaladas_mes_total'] = Count(
            'id',
            filter=(
                q_instalada_valida
                & Q(data_instalacao__gte=inicio_mes_data, data_instalacao__lte=ate_data)
            ),
        )

    agg = (
        _anotar_identificadores_limpos(
            Venda.all_objects.filter(empresa_id=empresa_id, ativo=True)
        )
        .aggregate(**agregacoes_diag)
    )

    pedidos_ja_faturados, instaladas_ja_faturadas = _contar_ja_faturados(empresa_id)
    vendas_criadas_mes_atual = int(agg.get('vendas_criadas_mes_atual') or 0)
    vendas_mes_com_identificador = int(agg.get('vendas_mes_com_identificador') or 0)
    vendas_com_identificador_total = int(agg.get('vendas_com_identificador_pedido_total') or 0)
    vendas_instaladas_validas_total = int(agg.get('vendas_instaladas_status_valido_total') or 0)

    if marco is not None:
        pedidos_antes_do_corte = int(agg.get('pedidos_pap_antes_do_corte') or 0)
        instaladas_antes_do_corte = int(agg.get('instaladas_antes_do_corte') or 0)
        pedidos_mes_antes_do_corte = int(agg.get('pedidos_mes_antes_do_corte') or 0)
        instaladas_mes_antes_do_corte = int(agg.get('instaladas_mes_antes_do_corte') or 0)
    else:
        pedidos_antes_do_corte = vendas_com_identificador_total
        instaladas_antes_do_corte = vendas_instaladas_validas_total
        pedidos_mes_antes_do_corte = vendas_mes_com_identificador
        instaladas_mes_antes_do_corte = int(agg.get('instaladas_mes_total') or 0)

    diagnostico = {
        'total_vendas_ativas': int(agg.get('total_vendas_ativas') or 0),
        'vendas_com_identificador_pedido_total': vendas_com_identificador_total,
        'vendas_com_pedido_pap_total': int(agg.get('vendas_com_pedido_pap_total') or 0),
        'vendas_com_ordem_servico_total': int(agg.get('vendas_com_ordem_servico_total') or 0),
        'vendas_instaladas_status_valido_total': vendas_instaladas_validas_total,
        'pedidos_pap_antes_do_corte': pedidos_antes_do_corte,
        'instaladas_antes_do_corte': instaladas_antes_do_corte,
        'pedidos_pap_ja_faturados': pedidos_ja_faturados,
        'instaladas_ja_faturadas': instaladas_ja_faturadas,
        'vendas_criadas_mes_atual': vendas_criadas_mes_atual,
        'vendas_mes_sem_identificador_pedido': max(
            0, vendas_criadas_mes_atual - vendas_mes_com_identificador
        ),
        'pedidos_mes_antes_do_corte': pedidos_mes_antes_do_corte,
        'instaladas_mes_antes_do_corte': instaladas_mes_antes_do_corte,
    }
    return qtd_pedidos, qtd_instaladas, diagnostico


def _buscar_amostra_pendentes(
    assinatura: Assinatura,
    *,
    ate: datetime,
    status_instalada_ids: list[int],
    qtd_pedidos: int,
    qtd_instaladas: int,
    limite_amostra: int,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]]]:
    """
    Busca apenas a amostra limitada (``[:limite_amostra]``) direto no banco via
    ``.values(...)`` para exibição na prévia — jamais utilizada na consolidação de fatura.
    """
    marco = assinatura.inicio_cobranca_variavel
    if marco is None or limite_amostra <= 0:
        return [], [], []

    empresa_id = assinatura.empresa_id
    amostra_pedidos: list[dict[str, Any]] = []
    amostra_instaladas: list[dict[str, Any]] = []
    vendas_pendentes: list[dict[str, Any]] = []

    if qtd_pedidos > 0:
        rows_ped = (
            _qs_pedidos_elegiveis(empresa_id, marco=marco, ate=ate)
            .order_by(Coalesce('data_pedido', 'data_criacao').desc(), '-id')
            .values('id', 'pedido_pap', 'ordem_servico', 'data_pedido', 'data_criacao', 'status_esteira__nome')[:limite_amostra]
        )
        for row in rows_ped:
            identificador = _identificador_pedido(row['pedido_pap'], row['ordem_servico'])
            dt_ref = row['data_pedido'] or row['data_criacao']
            dt_iso = dt_ref.isoformat() if dt_ref else None
            amostra_pedidos.append(
                {
                    'venda_id': row['id'],
                    'pedido_pap': identificador,
                    'ordem_servico': (row['ordem_servico'] or '').strip(),
                    'data_referencia': dt_iso,
                }
            )
            vendas_pendentes.append(
                {
                    'venda_id': row['id'],
                    'pedido_pap': identificador,
                    'tipo': ConsumoVendaFaturada.TipoEvento.PEDIDO_PAP,
                    'data': dt_iso,
                    'status_esteira': (row['status_esteira__nome'] or '').strip(),
                }
            )

    if qtd_instaladas > 0 and status_instalada_ids:
        rows_inst = (
            _qs_instaladas_elegiveis(
                empresa_id,
                marco=marco,
                ate=ate,
                status_instalada_ids=status_instalada_ids,
            )
            .order_by('-data_instalacao', '-id')
            .values('id', 'pedido_pap', 'ordem_servico', 'data_instalacao', 'status_esteira__nome')[:limite_amostra]
        )
        for row in rows_inst:
            identificador = _identificador_pedido(row['pedido_pap'], row['ordem_servico'])
            dt_iso = row['data_instalacao'].isoformat() if row['data_instalacao'] else None
            status_nome = (row['status_esteira__nome'] or '').strip()
            amostra_instaladas.append(
                {
                    'venda_id': row['id'],
                    'pedido_pap': identificador,
                    'ordem_servico': (row['ordem_servico'] or '').strip(),
                    'data_instalacao': dt_iso,
                    'status_esteira': status_nome,
                }
            )
            vendas_pendentes.append(
                {
                    'venda_id': row['id'],
                    'pedido_pap': identificador,
                    'tipo': ConsumoVendaFaturada.TipoEvento.VENDA_INSTALADA,
                    'data': dt_iso,
                    'status_esteira': status_nome,
                }
            )

    vendas_pendentes.sort(key=lambda r: (r['data'] or '', r['venda_id']), reverse=True)
    return amostra_pedidos, amostra_instaladas, vendas_pendentes[:limite_amostra]


def _montar_resumo_financeiro(
    assinatura: Assinatura,
    qtd_pedidos: int,
    qtd_instaladas: int,
    *,
    ate: datetime,
    amostra_pedidos: list[dict[str, Any]],
    amostra_instaladas: list[dict[str, Any]],
    vendas_pendentes: list[dict[str, Any]],
    diagnostico: dict[str, Any] | None = None,
) -> tuple[dict[str, Any], Decimal, Decimal]:
    plano = assinatura.plano
    mensalidade_fixa = _quantize_brl(Decimal(str(plano.preco_mensal)))

    if plano.cobra_por_uso and plano.faixas_pedido_pap:
        calc_pedidos = calcular_valor_faixas(
            qtd_pedidos,
            plano.faixas_pedido_pap,
            plano.modo_faixa_pedido,
        )
    else:
        calc_pedidos = {
            'modo': plano.modo_faixa_pedido,
            'quantidade': qtd_pedidos,
            'total': Decimal('0.00'),
            'faixas': [],
        }

    valor_unit_instalada = _quantize_brl(Decimal(str(plano.valor_venda_instalada or '0.00')))
    subtotal_pedidos = _quantize_brl(calc_pedidos['total']) if plano.cobra_por_uso else Decimal('0.00')
    subtotal_instaladas = (
        _quantize_brl(Decimal(qtd_instaladas) * valor_unit_instalada)
        if plano.cobra_por_uso
        else Decimal('0.00')
    )
    total_variavel = _quantize_brl(subtotal_pedidos + subtotal_instaladas)
    total_estimado = _quantize_brl(mensalidade_fixa + total_variavel)

    resumo: dict[str, Any] = {
        'cobra_por_uso': bool(plano.cobra_por_uso),
        'marco_corte_definido': assinatura.inicio_cobranca_variavel is not None,
        'inicio_cobranca_variavel': (
            assinatura.inicio_cobranca_variavel.isoformat()
            if assinatura.inicio_cobranca_variavel
            else None
        ),
        'referencia_ate': ate.isoformat(),
        'modo_faixa_pedido': plano.modo_faixa_pedido,
        'mensalidade_fixa': f'{mensalidade_fixa:.2f}',
        'valor_setup': f'{_quantize_brl(Decimal(str(plano.valor_setup or "0.00"))):.2f}',
        'pedidos_pap': {
            'quantidade': qtd_pedidos,
            'subtotal': f'{subtotal_pedidos:.2f}',
            'faixas': _serializar_detalhamento_faixas(calc_pedidos['faixas']),
        },
        'vendas_instaladas': {
            'quantidade': qtd_instaladas,
            'valor_unitario': f'{valor_unit_instalada:.2f}',
            'subtotal': f'{subtotal_instaladas:.2f}',
        },
        'total_variavel': f'{total_variavel:.2f}',
        'total_estimado': f'{total_estimado:.2f}',
        'amostra_pedidos': amostra_pedidos,
        'amostra_instaladas': amostra_instaladas,
        'vendas_pendentes': vendas_pendentes,
    }
    if diagnostico is not None:
        resumo['diagnostico'] = diagnostico
    return resumo, subtotal_pedidos, subtotal_instaladas


def simular_consumo_atual(
    assinatura: Assinatura,
    ate: datetime | None = None,
    *,
    limite_amostra: int = 50,
    incluir_diagnostico: bool = False,
) -> dict[str, Any]:
    """
    Prévia somente leitura do consumo variável pendente de faturamento no ciclo atual.

    Executa toda a contagem e diagnóstico diretamente no SQL (sem hidratar objetos
    ``Venda`` nem carregar milhares de linhas em Python) e limita apenas a amostra
    visual a ``[:limite_amostra]``.
    """
    referencia = ate or timezone.now()
    precisa_status = bool(assinatura.plano.cobra_por_uso and assinatura.inicio_cobranca_variavel) or incluir_diagnostico
    status_instalada_ids = (
        _obter_ids_status_instalada(assinatura.empresa_id) if precisa_status else []
    )

    qtd_pedidos, qtd_instaladas, diagnostico = _apurar_contagens_e_diagnostico_sql(
        assinatura,
        ate=referencia,
        status_instalada_ids=status_instalada_ids,
        incluir_diagnostico=incluir_diagnostico,
    )

    if assinatura.plano.cobra_por_uso and assinatura.inicio_cobranca_variavel is not None:
        amostra_pedidos, amostra_instaladas, vendas_pendentes = _buscar_amostra_pendentes(
            assinatura,
            ate=referencia,
            status_instalada_ids=status_instalada_ids,
            qtd_pedidos=qtd_pedidos,
            qtd_instaladas=qtd_instaladas,
            limite_amostra=limite_amostra,
        )
    else:
        amostra_pedidos, amostra_instaladas, vendas_pendentes = [], [], []

    resumo, _, _ = _montar_resumo_financeiro(
        assinatura,
        qtd_pedidos,
        qtd_instaladas,
        ate=referencia,
        amostra_pedidos=amostra_pedidos,
        amostra_instaladas=amostra_instaladas,
        vendas_pendentes=vendas_pendentes,
        diagnostico=diagnostico,
    )
    return resumo


def consolidar_consumo_na_fatura(
    assinatura: Assinatura,
    stripe_invoice_id: str,
    period_start: datetime,
    period_end: datetime,
    gateway: Any,
    *,
    invoice_data: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """
    Apura 100% do consumo variável pendente até ``period_end`` (timestamp de abertura da
    fatura draft na Stripe), anexa os ``InvoiceItem`` correspondentes com chave de
    idempotência, grava todos os registros imutáveis em ``ConsumoVendaFaturada`` e cria ou
    atualiza o rascunho de ``FaturaSaaS`` com ``detalhes_consumo``.
    """
    if not stripe_invoice_id:
        raise ValueError('stripe_invoice_id é obrigatório para consolidar consumo.')

    with transaction.atomic():
        assinatura_locked = (
            Assinatura.objects.select_for_update()
            .select_related('empresa', 'plano')
            .get(pk=assinatura.pk)
        )
        plano = assinatura_locked.plano
        empresa = assinatura_locked.empresa

        if not plano.cobra_por_uso:
            return {
                'consolidated': False,
                'already_consolidated': False,
                'reason': 'plan_without_usage',
            }

        if ConsumoVendaFaturada.objects.filter(stripe_invoice_id=stripe_invoice_id).exists():
            return {
                'consolidated': False,
                'already_consolidated': True,
                'stripe_invoice_id': stripe_invoice_id,
            }

        if assinatura_locked.inicio_cobranca_variavel is None:
            return {
                'consolidated': False,
                'already_consolidated': False,
                'reason': 'missing_cutoff',
            }

        pedidos_elegiveis, instaladas_elegiveis = _buscar_vendas_elegiveis_completas(
            assinatura_locked,
            ate=period_end,
        )
        qtd_pedidos = len(pedidos_elegiveis)
        qtd_instaladas = len(instaladas_elegiveis)

        resumo, subtotal_pedidos, subtotal_instaladas = _montar_resumo_financeiro(
            assinatura_locked,
            qtd_pedidos,
            qtd_instaladas,
            ate=period_end,
            amostra_pedidos=[],
            amostra_instaladas=[],
            vendas_pendentes=[],
            diagnostico=None,
        )

        customer_id = (
            (invoice_data or {}).get('customer')
            or assinatura_locked.stripe_customer_id
            or empresa.stripe_customer_id
            or assinatura_locked.gateway_customer_id
        )

        itens_criados: list[str] = []

        if subtotal_pedidos > Decimal('0.00'):
            modo_rotulo = (
                'modo graduado'
                if plano.modo_faixa_pedido == Plano.ModoFaixaPedido.GRADUADO
                else 'modo volume'
            )
            desc_pedidos = f'Pedidos PAP gerados ({qtd_pedidos} un — {modo_rotulo})'
            gateway.add_invoice_item(
                customer_id,
                stripe_invoice_id,
                desc_pedidos,
                subtotal_pedidos,
                idempotency_key=f'usage-{stripe_invoice_id}-pedido-pap',
                metadata={
                    'charge_type': 'usage_pedido_pap',
                    'empresa_id': str(empresa.pk),
                    'assinatura_id': str(assinatura_locked.pk),
                    'quantidade': str(qtd_pedidos),
                    'modo': plano.modo_faixa_pedido,
                },
            )
            itens_criados.append('PEDIDO_PAP')

        if subtotal_instaladas > Decimal('0.00'):
            valor_unit_br = _formatar_brl_simples(Decimal(str(plano.valor_venda_instalada)))
            desc_instaladas = (
                f'Taxa GROSS — Vendas instaladas ({qtd_instaladas} un × R$ {valor_unit_br})'
            )
            gateway.add_invoice_item(
                customer_id,
                stripe_invoice_id,
                desc_instaladas,
                subtotal_instaladas,
                idempotency_key=f'usage-{stripe_invoice_id}-venda-instalada',
                metadata={
                    'charge_type': 'usage_venda_instalada',
                    'empresa_id': str(empresa.pk),
                    'assinatura_id': str(assinatura_locked.pk),
                    'quantidade': str(qtd_instaladas),
                    'valor_unitario': f'{_quantize_brl(Decimal(str(plano.valor_venda_instalada))):.2f}',
                },
            )
            itens_criados.append('VENDA_INSTALADA')

        # Cria/atualiza o rascunho de FaturaSaaS com o demonstrativo do consumo
        detalhes = {
            **resumo,
            'competencia_inicio': period_start.isoformat(),
            'competencia_fim': period_end.isoformat(),
            'itens_stripe_anexados': itens_criados,
        }
        # Mantém detalhes_consumo enxuto (auditoria item a item fica em ConsumoVendaFaturada).
        detalhes.pop('amostra_pedidos', None)
        detalhes.pop('amostra_instaladas', None)
        detalhes.pop('vendas_pendentes', None)

        inv_dict = invoice_data or {}
        valor_draft = Decimal(resumo['total_estimado'])
        moeda = (inv_dict.get('currency') or 'brl').lower()
        descricao_fatura = (
            inv_dict.get('description')
            or f'Assinatura mensal + consumo variável — {plano.nome}'
        ).strip()[:255]

        fatura, _ = FaturaSaaS.objects.update_or_create(
            stripe_invoice_id=stripe_invoice_id,
            defaults={
                'empresa': empresa,
                'assinatura': assinatura_locked,
                'valor': valor_draft,
                'moeda': moeda,
                'vencimento': period_end,
                'status': FaturaSaaS.Status.DRAFT,
                'hosted_invoice_url': inv_dict.get('hosted_invoice_url') or '',
                'invoice_pdf': inv_dict.get('invoice_pdf') or '',
                'descricao': descricao_fatura,
                'detalhes_consumo': detalhes,
            },
        )

        registros: list[ConsumoVendaFaturada] = []
        for item in pedidos_elegiveis:
            registros.append(
                ConsumoVendaFaturada(
                    empresa=empresa,
                    assinatura=assinatura_locked,
                    fatura=fatura,
                    stripe_invoice_id=stripe_invoice_id,
                    venda_id=item['venda_id'],
                    pedido_pap_snapshot=item['pedido_pap'][:80],
                    tipo_evento=ConsumoVendaFaturada.TipoEvento.PEDIDO_PAP,
                    competencia_inicio=period_start,
                    competencia_fim=period_end,
                )
            )
        for item in instaladas_elegiveis:
            registros.append(
                ConsumoVendaFaturada(
                    empresa=empresa,
                    assinatura=assinatura_locked,
                    fatura=fatura,
                    stripe_invoice_id=stripe_invoice_id,
                    venda_id=item['venda_id'],
                    pedido_pap_snapshot=item['pedido_pap'][:80],
                    tipo_evento=ConsumoVendaFaturada.TipoEvento.VENDA_INSTALADA,
                    competencia_inicio=period_start,
                    competencia_fim=period_end,
                )
            )

        if registros:
            ConsumoVendaFaturada.objects.bulk_create(registros)

        return {
            'consolidated': True,
            'already_consolidated': False,
            'stripe_invoice_id': stripe_invoice_id,
            'fatura_id': fatura.pk,
            'pedidos_faturados': qtd_pedidos,
            'instaladas_faturadas': qtd_instaladas,
            'subtotal_pedidos': f'{subtotal_pedidos:.2f}',
            'subtotal_instaladas': f'{subtotal_instaladas:.2f}',
            'itens_criados': itens_criados,
        }
