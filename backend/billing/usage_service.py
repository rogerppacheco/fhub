"""
Motor de apuração e consolidação de cobrança híbrida (Mensalidade Fixa + Pedidos PAP
por Faixas + Taxa GROSS por Venda Instalada).

Regras de isolamento e segurança:
- Usa sempre ``Venda.all_objects.filter(empresa=assinatura.empresa, ativo=True)`` para
  funcionar com segurança tanto em webhooks (sem tenant no contexto) quanto no Control
  Plane (``/api/platform/``) e na área do cliente (``/api/billing/``), sem risco de
  contaminação com a Empresa Matriz ou vazamento entre tenants.
- Todos os cálculos monetários usam exclusivamente ``Decimal`` com ``ROUND_HALF_UP``.
- Fail-safe: se ``assinatura.inicio_cobranca_variavel`` estiver vazio, retorna 0 vendas
  elegíveis para jamais cobrar base legada retroativamente.
- Critério de ``PEDIDO_PAP``: venda ativa com ``pedido_pap`` não vazio OU
  ``ordem_servico`` não vazia, com ``Coalesce(data_pedido, data_criacao) >= corte`` e
  trava única ``(empresa, venda_id, 'PEDIDO_PAP')`` (vendas com ambos os campos são
  cobradas apenas uma vez).
"""
import unicodedata
from datetime import datetime
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from typing import Any

from django.db import transaction
from django.db.models import Q
from django.db.models.functions import Coalesce
from django.utils import timezone

from crm_app.models import Venda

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


def _filtro_possui_identificador_pedido() -> Q:
    return (
        (Q(pedido_pap__isnull=False) & ~Q(pedido_pap=''))
        | (Q(ordem_servico__isnull=False) & ~Q(ordem_servico=''))
    )


def _buscar_vendas_elegiveis(
    assinatura: Assinatura,
    *,
    ate: datetime,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """
    Retorna ``(pedidos_elegiveis, instaladas_elegiveis)`` para a assinatura até ``ate``.

    Trava de segurança: se ``inicio_cobranca_variavel`` estiver vazio, retorna listas vazias.
    """
    marco = assinatura.inicio_cobranca_variavel
    if marco is None:
        return [], []

    empresa_id = assinatura.empresa_id

    faturadas_pedido = set(
        ConsumoVendaFaturada.objects.filter(
            empresa_id=empresa_id,
            tipo_evento=ConsumoVendaFaturada.TipoEvento.PEDIDO_PAP,
        ).values_list('venda_id', flat=True)
    )
    faturadas_instalada = set(
        ConsumoVendaFaturada.objects.filter(
            empresa_id=empresa_id,
            tipo_evento=ConsumoVendaFaturada.TipoEvento.VENDA_INSTALADA,
        ).values_list('venda_id', flat=True)
    )

    # 1) PEDIDO_PAP: pedido_pap OU ordem_servico preenchido, Coalesce(data_pedido, data_criacao) >= corte e <= ate
    pedidos_qs = (
        Venda.all_objects.filter(
            empresa_id=empresa_id,
            ativo=True,
        )
        .filter(_filtro_possui_identificador_pedido())
        .annotate(data_ref_pedido=Coalesce('data_pedido', 'data_criacao'))
        .filter(
            data_ref_pedido__gte=marco,
            data_ref_pedido__lte=ate,
        )
        .order_by('data_ref_pedido', 'id')
        .values('id', 'pedido_pap', 'ordem_servico', 'data_ref_pedido', 'status_esteira__nome')
    )
    if faturadas_pedido:
        pedidos_qs = pedidos_qs.exclude(id__in=faturadas_pedido)

    pedidos_elegiveis: list[dict[str, Any]] = []
    for row in pedidos_qs:
        identificador = _identificador_pedido(row['pedido_pap'], row['ordem_servico'])
        if not identificador:
            continue
        pedidos_elegiveis.append(
            {
                'venda_id': row['id'],
                'pedido_pap': identificador,
                'pedido_pap_bruto': (row['pedido_pap'] or '').strip(),
                'ordem_servico': (row['ordem_servico'] or '').strip(),
                'data_referencia': row['data_ref_pedido'],
                'status_esteira': (row['status_esteira__nome'] or '').strip(),
            }
        )

    # 2) VENDA_INSTALADA (Taxa GROSS): data_instalacao no intervalo (fuso local) + status_esteira == instalada/instalado
    marco_data = timezone.localtime(marco).date()
    ate_data = timezone.localtime(ate).date()

    instaladas_qs = (
        Venda.all_objects.filter(
            empresa_id=empresa_id,
            ativo=True,
            data_instalacao__isnull=False,
            data_instalacao__gte=marco_data,
            data_instalacao__lte=ate_data,
            status_esteira__isnull=False,
        )
        .order_by('data_instalacao', 'id')
        .values('id', 'pedido_pap', 'ordem_servico', 'data_instalacao', 'status_esteira__nome')
    )
    if faturadas_instalada:
        instaladas_qs = instaladas_qs.exclude(id__in=faturadas_instalada)

    instaladas_elegiveis: list[dict[str, Any]] = []
    for row in instaladas_qs:
        nome_status = _normalizar_nome_status(row['status_esteira__nome'])
        if nome_status not in STATUS_INSTALADA_VALIDOS:
            continue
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


def _calcular_diagnostico_consumo(
    assinatura: Assinatura,
    *,
    ate: datetime,
) -> dict[str, Any]:
    """
    Coleta indicadores somente leitura de transparência sobre a base do tenant
    (totais, vendas fora do corte, já faturadas e situação no mês atual).
    """
    empresa_id = assinatura.empresa_id
    marco = assinatura.inicio_cobranca_variavel
    ate_local = timezone.localtime(ate)
    inicio_mes_local = ate_local.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    inicio_mes_data = inicio_mes_local.date()
    ate_data = ate_local.date()

    base_ativas = Venda.all_objects.filter(empresa_id=empresa_id, ativo=True)
    total_vendas_ativas = base_ativas.count()

    qs_com_identificador = base_ativas.filter(_filtro_possui_identificador_pedido())
    vendas_com_identificador_total = qs_com_identificador.count()
    vendas_com_pedido_pap_total = base_ativas.filter(
        pedido_pap__isnull=False
    ).exclude(pedido_pap='').count()
    vendas_com_ordem_servico_total = base_ativas.filter(
        ordem_servico__isnull=False
    ).exclude(ordem_servico='').count()

    # Contagem de vendas com status_esteira normalizado == instalada/instalado
    instaladas_validas_rows = list(
        base_ativas.filter(
            data_instalacao__isnull=False,
            status_esteira__isnull=False,
        ).values_list('data_instalacao', 'status_esteira__nome')
    )
    instaladas_datas_validas = [
        dt for dt, st in instaladas_validas_rows if _normalizar_nome_status(st) in STATUS_INSTALADA_VALIDOS
    ]
    vendas_instaladas_validas_total = len(instaladas_datas_validas)

    pedidos_ja_faturados = ConsumoVendaFaturada.objects.filter(
        empresa_id=empresa_id,
        tipo_evento=ConsumoVendaFaturada.TipoEvento.PEDIDO_PAP,
    ).count()
    instaladas_ja_faturadas = ConsumoVendaFaturada.objects.filter(
        empresa_id=empresa_id,
        tipo_evento=ConsumoVendaFaturada.TipoEvento.VENDA_INSTALADA,
    ).count()

    vendas_mes_qs = base_ativas.annotate(
        data_ref_pedido=Coalesce('data_pedido', 'data_criacao')
    ).filter(data_ref_pedido__gte=inicio_mes_local, data_ref_pedido__lte=ate)
    vendas_criadas_mes_atual = vendas_mes_qs.count()
    vendas_mes_com_identificador_qs = vendas_mes_qs.filter(_filtro_possui_identificador_pedido())
    vendas_mes_com_identificador = vendas_mes_com_identificador_qs.count()
    vendas_mes_sem_identificador = max(0, vendas_criadas_mes_atual - vendas_mes_com_identificador)

    instaladas_mes_datas = [
        dt for dt in instaladas_datas_validas if inicio_mes_data <= dt <= ate_data
    ]

    if marco is not None:
        marco_data = timezone.localtime(marco).date()
        pedidos_antes_do_corte = (
            qs_com_identificador.annotate(data_ref_pedido=Coalesce('data_pedido', 'data_criacao'))
            .filter(data_ref_pedido__lt=marco)
            .count()
        )
        instaladas_antes_do_corte = sum(1 for dt in instaladas_datas_validas if dt < marco_data)
        pedidos_mes_antes_do_corte = vendas_mes_com_identificador_qs.filter(
            data_ref_pedido__lt=marco
        ).count()
        instaladas_mes_antes_do_corte = sum(1 for dt in instaladas_mes_datas if dt < marco_data)
    else:
        pedidos_antes_do_corte = vendas_com_identificador_total
        instaladas_antes_do_corte = vendas_instaladas_validas_total
        pedidos_mes_antes_do_corte = vendas_mes_com_identificador
        instaladas_mes_antes_do_corte = len(instaladas_mes_datas)

    return {
        'total_vendas_ativas': total_vendas_ativas,
        'vendas_com_identificador_pedido_total': vendas_com_identificador_total,
        'vendas_com_pedido_pap_total': vendas_com_pedido_pap_total,
        'vendas_com_ordem_servico_total': vendas_com_ordem_servico_total,
        'vendas_instaladas_status_valido_total': vendas_instaladas_validas_total,
        'pedidos_pap_antes_do_corte': pedidos_antes_do_corte,
        'instaladas_antes_do_corte': instaladas_antes_do_corte,
        'pedidos_pap_ja_faturados': pedidos_ja_faturados,
        'instaladas_ja_faturadas': instaladas_ja_faturadas,
        'vendas_criadas_mes_atual': vendas_criadas_mes_atual,
        'vendas_mes_sem_identificador_pedido': vendas_mes_sem_identificador,
        'pedidos_mes_antes_do_corte': pedidos_mes_antes_do_corte,
        'instaladas_mes_antes_do_corte': instaladas_mes_antes_do_corte,
    }


def _montar_resumo_consumo(
    assinatura: Assinatura,
    pedidos_elegiveis: list[dict[str, Any]],
    instaladas_elegiveis: list[dict[str, Any]],
    *,
    ate: datetime,
    limite_amostra: int = 50,
    incluir_diagnostico: bool = False,
) -> tuple[dict[str, Any], Decimal, Decimal]:
    plano = assinatura.plano
    mensalidade_fixa = _quantize_brl(Decimal(str(plano.preco_mensal)))
    qtd_pedidos = len(pedidos_elegiveis)
    qtd_instaladas = len(instaladas_elegiveis)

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

    amostra_pedidos = [
        {
            'venda_id': item['venda_id'],
            'pedido_pap': item['pedido_pap'],
            'ordem_servico': item.get('ordem_servico', ''),
            'data_referencia': item['data_referencia'].isoformat() if item['data_referencia'] else None,
        }
        for item in pedidos_elegiveis[:limite_amostra]
    ]
    amostra_instaladas = [
        {
            'venda_id': item['venda_id'],
            'pedido_pap': item['pedido_pap'],
            'ordem_servico': item.get('ordem_servico', ''),
            'data_instalacao': item['data_instalacao'].isoformat() if item['data_instalacao'] else None,
            'status_esteira': item['status_esteira'],
        }
        for item in instaladas_elegiveis[:limite_amostra]
    ]

    vendas_pendentes: list[dict[str, Any]] = []
    for item in pedidos_elegiveis[:limite_amostra]:
        vendas_pendentes.append(
            {
                'venda_id': item['venda_id'],
                'pedido_pap': item['pedido_pap'],
                'tipo': ConsumoVendaFaturada.TipoEvento.PEDIDO_PAP,
                'data': item['data_referencia'].isoformat() if item['data_referencia'] else None,
                'status_esteira': item.get('status_esteira', ''),
            }
        )
    for item in instaladas_elegiveis[:limite_amostra]:
        vendas_pendentes.append(
            {
                'venda_id': item['venda_id'],
                'pedido_pap': item['pedido_pap'],
                'tipo': ConsumoVendaFaturada.TipoEvento.VENDA_INSTALADA,
                'data': item['data_instalacao'].isoformat() if item['data_instalacao'] else None,
                'status_esteira': item.get('status_esteira', ''),
            }
        )
    vendas_pendentes.sort(key=lambda r: (r['data'] or '', r['venda_id']), reverse=True)
    vendas_pendentes = vendas_pendentes[:limite_amostra]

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
    if incluir_diagnostico:
        resumo['diagnostico'] = _calcular_diagnostico_consumo(assinatura, ate=ate)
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
    """
    referencia = ate or timezone.now()
    if assinatura.plano.cobra_por_uso:
        pedidos, instaladas = _buscar_vendas_elegiveis(assinatura, ate=referencia)
    else:
        pedidos, instaladas = [], []

    resumo, _, _ = _montar_resumo_consumo(
        assinatura,
        pedidos,
        instaladas,
        ate=referencia,
        limite_amostra=limite_amostra,
        incluir_diagnostico=incluir_diagnostico,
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
    Apura o consumo variável pendente até ``period_end`` (timestamp de abertura da
    fatura draft na Stripe), anexa os ``InvoiceItem`` correspondentes com chave de
    idempotência, grava os registros imutáveis em ``ConsumoVendaFaturada`` e cria ou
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

        pedidos_elegiveis, instaladas_elegiveis = _buscar_vendas_elegiveis(
            assinatura_locked,
            ate=period_end,
        )
        resumo, subtotal_pedidos, subtotal_instaladas = _montar_resumo_consumo(
            assinatura_locked,
            pedidos_elegiveis,
            instaladas_elegiveis,
            ate=period_end,
            limite_amostra=50,
            incluir_diagnostico=False,
        )

        customer_id = (
            (invoice_data or {}).get('customer')
            or assinatura_locked.stripe_customer_id
            or empresa.stripe_customer_id
            or assinatura_locked.gateway_customer_id
        )

        qtd_pedidos = len(pedidos_elegiveis)
        qtd_instaladas = len(instaladas_elegiveis)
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
