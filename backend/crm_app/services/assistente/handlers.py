"""Handlers dos comandos ativos. Cada um reusa um serviço já existente no Fhub."""

from __future__ import annotations

import logging
import re
from typing import Any

from django.db.models import Q
from django.utils import timezone

from crm_app.services.assistente.mascaras import mascarar_cpf, mascarar_texto, somente_digitos
from crm_app.services.assistente.registry import ComandoDef, comandos_visiveis

logger = logging.getLogger(__name__)

LINK_PAINEL_DFV = (
    'https://app.powerbi.com/view?r=eyJrIjoiZmEwOTQxZDUtMWNhMC00ZDJkLWFlMGQtNmNjYzNjYzA4YzQx'
    'IiwidCI6Ijg1YjI4NDIxLWQ0NWEtNGIwNy04ODlkLTI0YjUyOGM3ZjI1MCJ9&disablecdnExpiration=1786650726'
)

_MAX_LINHAS = 30


def card(
    titulo: str,
    resumo: str,
    *,
    colunas: list[str] | None = None,
    linhas: list[list[str]] | None = None,
    badges: list[dict[str, str]] | None = None,
    links: list[dict[str, str]] | None = None,
    aviso: str = '',
) -> dict[str, Any]:
    linhas = linhas or []
    texto = [titulo, resumo]
    for linha in linhas:
        texto.append(' | '.join(linha))
    if aviso:
        texto.append(aviso)
    return {
        'titulo': titulo,
        'resumo': resumo,
        'colunas': colunas or [],
        'linhas': linhas,
        'badges': badges or [],
        'links': links or [],
        'aviso': aviso,
        'texto_copia': '\n'.join(parte for parte in texto if parte),
    }


def _erro(titulo: str, mensagem: str) -> dict[str, Any]:
    return card(titulo, mensagem, badges=[{'texto': 'Atenção', 'tom': 'alerta'}])


def handler_menu(usuario: Any, argumento: str) -> dict[str, Any]:
    del argumento
    linhas = [
        [item.codigo, item.titulo, 'Disponível' if item.status == 'ativo' else 'Fase 2']
        for item in comandos_visiveis(usuario)
        if item.codigo != 'MENU'
    ]
    return card(
        'Menu do assistente',
        'Toque em um atalho ou digite o comando. Itens da Fase 2 ainda não executam consulta.',
        colunas=['Comando', 'O que faz', 'Situação'],
        linhas=linhas,
    )


def handler_link_dfv(usuario: Any, argumento: str) -> dict[str, Any]:
    del usuario, argumento
    return card(
        'Painel DFV',
        'Link do painel completo já usado pelo bot.',
        links=[{'rotulo': 'Abrir painel DFV', 'url': LINK_PAINEL_DFV}],
    )


def _linhas_fachada(registros: list[dict[str, Any]]) -> list[list[str]]:
    linhas: list[list[str]] = []
    for item in registros[:_MAX_LINHAS]:
        linhas.append([
            str(item.get('NO_FACHADA') or ''),
            str(item.get('LOGRADOURO') or ''),
            str(item.get('BAIRRO') or ''),
            str(item.get('MUNICIPIO') or ''),
            str(item.get('VIABILIDADE_ATUAL') or ''),
            str(item.get('CODIGO_CDO') or ''),
        ])
    return linhas


def handler_dfv(usuario: Any, argumento: str) -> dict[str, Any]:
    del usuario
    from crm_app.services.dfv_powerbi_service import (
        DfvPowerBiDisabled,
        DfvPowerBiError,
        DfvPowerBiTimeout,
        consultar_fachadas_por_cep,
        limpar_cep,
    )

    cep = limpar_cep(argumento)
    if len(cep) != 8:
        return _erro('DFV', 'Informe um CEP com 8 dígitos. Exemplo: DFV 30140071.')
    try:
        registros = consultar_fachadas_por_cep(cep)
    except DfvPowerBiDisabled:
        return _erro('DFV', 'A consulta DFV no Power BI está desligada neste ambiente.')
    except DfvPowerBiTimeout:
        return _erro('DFV', 'A consulta DFV excedeu o tempo. Tente de novo em instantes.')
    except DfvPowerBiError:
        logger.warning('[assistente] Falha na consulta DFV')
        return _erro('DFV', 'Não foi possível consultar o Power BI agora.')
    if not registros:
        return card('DFV', f'Nenhuma fachada encontrada para o CEP {cep}.')
    extra = '' if len(registros) <= _MAX_LINHAS else f'Mostrando {_MAX_LINHAS} de {len(registros)}.'
    return card(
        f'DFV {cep}',
        f'{len(registros)} fachada(s) no Power BI.',
        colunas=['Número', 'Logradouro', 'Bairro', 'Cidade', 'Viabilidade', 'CDO'],
        linhas=_linhas_fachada(registros),
        aviso=extra,
    )


def handler_cdoe(usuario: Any, argumento: str) -> dict[str, Any]:
    del usuario
    from crm_app.services.dfv_powerbi_service import (
        DfvPowerBiDisabled,
        DfvPowerBiError,
        DfvPowerBiTimeout,
        consultar_fachadas_por_cdo,
        limpar_codigo_cdo,
    )

    partes = (argumento or '').split()
    if not partes:
        return _erro('CDOE', 'Informe o código do CDO. Exemplo: CDOE 28005 MG.')
    codigo = limpar_codigo_cdo(partes[0])
    uf = partes[1].upper() if len(partes) > 1 else None
    if not codigo:
        return _erro('CDOE', 'Código de CDO inválido.')
    try:
        registros, encontrado = consultar_fachadas_por_cdo(codigo, uf)
    except DfvPowerBiDisabled:
        return _erro('CDOE', 'A consulta CDOE no Power BI está desligada neste ambiente.')
    except DfvPowerBiTimeout:
        return _erro('CDOE', 'A consulta CDOE excedeu o tempo. Tente de novo em instantes.')
    except DfvPowerBiError:
        logger.warning('[assistente] Falha na consulta CDOE')
        return _erro('CDOE', 'Não foi possível consultar o Power BI agora.')
    if not registros:
        return card('CDOE', f'Nenhum endereço encontrado para {encontrado or codigo}.')
    return card(
        f'CDOE {encontrado}',
        f'{len(registros)} endereço(s) no Power BI.',
        colunas=['Número', 'Logradouro', 'Bairro', 'Cidade', 'Viabilidade', 'CDO'],
        linhas=_linhas_fachada(registros),
    )


def handler_viabilidade(usuario: Any, argumento: str) -> dict[str, Any]:
    del usuario
    from crm_app.utils import consultar_viabilidade_kmz

    digitos = somente_digitos(argumento)
    partes = (argumento or '').split()
    cep = ''
    numero = ''
    if len(partes) >= 2:
        cep = somente_digitos(partes[0])
        numero = somente_digitos(partes[1])
    elif len(digitos) > 8:
        cep, numero = digitos[:8], digitos[8:]
    if len(cep) != 8 or not numero:
        return _erro('Viabilidade', 'Informe CEP e número. Exemplo: VIABILIDADE 30140071 120.')
    texto = consultar_viabilidade_kmz(cep, numero) or ''
    limpo = re.sub(r'[*_]', '', texto).strip()
    return card('Viabilidade', limpo or 'Consulta sem retorno.')


def handler_apoia(usuario: Any, argumento: str) -> dict[str, Any]:
    del usuario
    from crm_app.models import FhubApoia

    termo = (argumento or '').strip()
    if len(termo) < 2:
        return _erro('Apoia', 'Digite ao menos 2 caracteres. Exemplo: APOIA fibra.')
    arquivos = list(
        FhubApoia.objects.filter(ativo=True)
        .filter(Q(titulo__icontains=termo) | Q(nome_original__icontains=termo))
        .order_by('titulo')[:_MAX_LINHAS]
    )
    if not arquivos:
        return card('Apoia', f'Nenhum material encontrado para “{termo}”.')
    linhas = [
        [arq.titulo or '', arq.nome_original or '', arq.categoria or '']
        for arq in arquivos
    ]
    resultado = card(
        'Apoia',
        f'{len(arquivos)} arquivo(s). Use Baixar para salvar o material.',
        colunas=['Título', 'Arquivo', 'Categoria'],
        linhas=linhas,
    )
    resultado['arquivos'] = [
        {'id': arq.id, 'titulo': arq.titulo or arq.nome_original or 'Arquivo'}
        for arq in arquivos
    ]
    return resultado


def _ids_equipe(usuario: Any) -> list[int]:
    ids = list(usuario.liderados.values_list('id', flat=True))
    ids.append(usuario.id)
    return ids


def _restringir_por_vendedor(qs: Any, usuario: Any, campo: str = 'vendedor') -> Any:
    """Vendedor vê só o que é seu; supervisor vê a equipe; gestão vê o tenant."""
    from crm_app.perfis_acesso import GRUPOS_VISUALIZACAO_GESTAO
    from crm_app.utils import is_member

    if is_member(usuario, GRUPOS_VISUALIZACAO_GESTAO):
        return qs
    if is_member(usuario, ['Supervisor']):
        return qs.filter(**{f'{campo}_id__in': _ids_equipe(usuario)})
    return qs.filter(**{campo: usuario})


def _vendas_por_chave(chave: str, usuario: Any):
    from crm_app.models import Venda

    qs = Venda.objects.filter(ativo=True).select_related(
        'cliente', 'status_esteira', 'status_tratamento', 'vendedor',
    )
    qs = _restringir_por_vendedor(qs, usuario)
    digitos = somente_digitos(chave)
    filtros = Q(ordem_servico__iexact=chave.strip()) | Q(pedido_pap__iexact=chave.strip())
    if digitos:
        filtros |= Q(ordem_servico=digitos) | Q(pedido_pap=digitos)
        if len(digitos) in (11, 14):
            filtros |= Q(cliente__cpf_cnpj=digitos) | Q(cliente__cpf_cnpj=chave.strip())
    return qs.filter(filtros).order_by('-data_criacao')[:10]


def _linha_venda(venda: Any) -> list[str]:
    cliente = getattr(venda, 'cliente', None)
    documento = mascarar_cpf(getattr(cliente, 'cpf_cnpj', '') or '')
    esteira = getattr(getattr(venda, 'status_esteira', None), 'nome', '') or '—'
    return [
        venda.ordem_servico or '—',
        venda.pedido_pap or '—',
        getattr(cliente, 'nome_razao_social', '') or '—',
        documento,
        esteira,
    ]


def handler_status(usuario: Any, argumento: str) -> dict[str, Any]:
    chave = (argumento or '').strip()
    if not chave:
        return _erro('Status', 'Informe a O.S., o pedido ou o CPF cadastrado no Fhub.')
    vendas = list(_vendas_por_chave(chave, usuario))
    if not vendas:
        return card(
            'Status',
            'Nenhuma venda desta empresa corresponde à busca.',
            aviso='A consulta online no PAP ainda não está disponível no assistente web.',
        )
    return card(
        'Status na esteira',
        f'{len(vendas)} venda(s) encontrada(s) no Fhub.',
        colunas=['O.S.', 'Pedido', 'Cliente', 'Documento', 'Esteira'],
        linhas=[_linha_venda(v) for v in vendas],
        aviso='Consulta local da esteira. O status online do PAP permanece na Fase 2.',
    )


def handler_pedido(usuario: Any, argumento: str) -> dict[str, Any]:
    return handler_status(usuario, argumento)


def handler_andamento(usuario: Any, argumento: str) -> dict[str, Any]:
    del argumento
    from crm_app.models import Venda
    from crm_app.utils import is_member

    hoje = timezone.localdate()
    qs = (
        Venda.objects.filter(ativo=True, data_agendamento=hoje)
        .select_related('cliente', 'status_esteira', 'vendedor', 'status_agendamento')
        .order_by('periodo_agendamento', 'id')
    )
    if not is_member(usuario, ['Diretoria', 'Admin', 'BackOffice']):
        qs = qs.filter(vendedor=usuario)
    vendas = list(qs[:_MAX_LINHAS])
    if not vendas:
        return card('Andamento', 'Nenhum agendamento encontrado para hoje.')
    linhas = []
    for venda in vendas:
        cliente = venda.cliente
        linhas.append([
            venda.ordem_servico or '—',
            getattr(cliente, 'nome_razao_social', '') or '—',
            venda.periodo_agendamento or '—',
            getattr(venda.status_agendamento, 'nome', '') or '—',
            getattr(venda.status_esteira, 'nome', '') or '—',
        ])
    return card(
        'Andamento de hoje',
        f'{len(vendas)} agendamento(s) na esteira.',
        colunas=['O.S.', 'Cliente', 'Período', 'Agendamento', 'Esteira'],
        linhas=linhas,
    )


def handler_fatura(usuario: Any, argumento: str) -> dict[str, Any]:
    from crm_app.models import ContratoM10
    from crm_app.perfis_acesso import GRUPOS_VISUALIZACAO_GESTAO
    from crm_app.utils import is_member

    chave = (argumento or '').strip()
    if not chave:
        return _erro('Fatura', 'Informe o CPF, o contrato ou a O.S. cadastrados no Fhub.')
    digitos = somente_digitos(chave)
    filtros = Q(numero_contrato__iexact=chave) | Q(ordem_servico__iexact=chave)
    if digitos:
        filtros |= Q(cpf_cliente=digitos) | Q(cpf_cliente=chave) | Q(ordem_servico=digitos)
    contratos_qs = ContratoM10.objects.filter(filtros).prefetch_related('faturas').order_by('-id')
    if not is_member(usuario, GRUPOS_VISUALIZACAO_GESTAO):
        if is_member(usuario, ['Supervisor']):
            ids = _ids_equipe(usuario)
            contratos_qs = contratos_qs.filter(Q(vendedor_id__in=ids) | Q(venda__vendedor_id__in=ids))
        else:
            contratos_qs = contratos_qs.filter(Q(vendedor=usuario) | Q(venda__vendedor=usuario))
    contratos = list(contratos_qs[:5])
    if not contratos:
        return card(
            'Fatura',
            'Nenhum contrato desta empresa corresponde à busca.',
            aviso='A 2ª via ao vivo no site da Nio ainda não está disponível no assistente web.',
        )
    linhas: list[list[str]] = []
    for contrato in contratos:
        for fatura in list(contrato.faturas.all())[:10]:
            linhas.append([
                contrato.numero_contrato,
                mascarar_cpf(contrato.cpf_cliente or ''),
                str(fatura.numero_fatura),
                fatura.status,
                fatura.data_vencimento.strftime('%d/%m/%Y') if fatura.data_vencimento else '—',
                f'{fatura.valor:.2f}',
            ])
    if not linhas:
        return card('Fatura', 'O contrato existe, mas ainda não há faturas registradas no Fhub.')
    return card(
        'Faturas no Fhub',
        f'{len(linhas)} fatura(s) registrada(s).',
        colunas=['Contrato', 'Documento', 'Nº', 'Status', 'Vencimento', 'Valor'],
        linhas=linhas[:_MAX_LINHAS],
        aviso='Dados locais de qualidade. A consulta ao vivo na Nio permanece na Fase 2.',
    )


def handler_comissao(usuario: Any, argumento: str) -> dict[str, Any]:
    del argumento
    from crm_app.services.comissionamento_service import gerar_relatorio_comissionamento

    hoje = timezone.localdate()
    relatorio = gerar_relatorio_comissionamento(hoje.year, hoje.month, usuario_escopo=usuario)
    consultores = relatorio.get('relatorio_consultores') or []
    if not consultores:
        return card('Comissão', f'Sem movimento de comissão em {relatorio.get("periodo") or "este mês"}.')
    linhas = [
        [
            str(item.get('consultor_nome') or ''),
            str(item.get('qtd_instaladas') or 0),
            str(item.get('valor_liquido') or 0),
        ]
        for item in consultores[:_MAX_LINHAS]
    ]
    return card(
        f'Comissão {relatorio.get("periodo") or ""}'.strip(),
        'Resumo do relatório de comissionamento do mês.',
        colunas=['Consultor', 'Instaladas', 'Líquido'],
        linhas=linhas,
    )


def _contexto_tenant(pergunta: str) -> str:
    from crm_app.models import DocumentoConhecimentoIA

    termos = [t for t in re.split(r'\W+', pergunta.lower()) if len(t) >= 4][:6]
    docs = DocumentoConhecimentoIA.objects.filter(ativo=True).order_by('-data_upload')[:20]
    trechos: list[str] = []
    for doc in docs:
        texto = (doc.conteudo_extraido or '').strip()
        if not texto:
            continue
        baixo = texto.lower()
        if termos and not any(termo in baixo or termo in (doc.titulo or '').lower() for termo in termos):
            continue
        trechos.append(f'[{doc.titulo}]\n{texto[:1200]}')
        if len(trechos) >= 4:
            break
    return '\n\n'.join(trechos)


def handler_ia(usuario: Any, argumento: str) -> dict[str, Any]:
    pergunta = (argumento or '').strip()
    if len(pergunta) < 2:
        return _erro('Dúvida', 'Escreva a pergunta com um pouco mais de detalhe.')
    contexto = _contexto_tenant(pergunta)
    if not contexto:
        return card(
            'Dúvida',
            'Não encontrei isso na base de conhecimento desta empresa.',
            aviso='A resposta usa só documentos do próprio tenant e não inventa preço, data ou status.',
        )

    prompt = (
        'Você responde apenas com base nos documentos da empresa abaixo. '
        'Não invente preço, data, prazo ou status. Se o documento não tiver a informação, diga que não consta.\n\n'
        f'DOCUMENTOS:\n{contexto}'
    )
    resposta = None
    try:
        from crm_app.groq_service import GROQ_API_KEY, responder_com_groq_custom

        if GROQ_API_KEY:
            resposta = responder_com_groq_custom(pergunta, prompt)
    except Exception:
        logger.warning('[assistente] Groq indisponível para dúvida livre')
    if not resposta:
        try:
            from crm_app.gemini_service import responder_com_gemini_custom

            resposta = responder_com_gemini_custom(pergunta, prompt)
        except Exception:
            logger.warning('[assistente] Gemini indisponível para dúvida livre')

    if resposta:
        return card(
            'Dúvida',
            mascarar_texto(resposta),
            aviso='Resposta limitada aos documentos desta empresa.',
        )
    return card(
        'Dúvida',
        'Trechos da base de conhecimento desta empresa:',
        aviso=mascarar_texto(contexto[:1500]),
    )


HANDLERS = {
    'MENU': handler_menu,
    'LINK_DFV': handler_link_dfv,
    'DFV': handler_dfv,
    'CDOE': handler_cdoe,
    'VIABILIDADE': handler_viabilidade,
    'APOIA': handler_apoia,
    'STATUS': handler_status,
    'PEDIDO': handler_pedido,
    'ANDAMENTO': handler_andamento,
    'FATURA': handler_fatura,
    'COMISSAO': handler_comissao,
    'IA': handler_ia,
}


def executar_handler(comando: ComandoDef, usuario: Any, argumento: str) -> dict[str, Any]:
    handler = HANDLERS.get(comando.codigo)
    if handler is None:
        return _erro(comando.titulo, 'Este comando ainda não tem execução no assistente web.')
    return handler(usuario, argumento)
