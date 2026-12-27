"""Catálogo declarativo do assistente web."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Callable

from crm_app.utils import is_member


@dataclass(frozen=True)
class ComandoDef:
    codigo: str
    titulo: str
    categoria: str
    placeholder_input: str
    exige_input: str
    modo: str
    permissoes_permitidas: tuple[str, ...]
    status: str
    descricao: str
    handler: str | None = None


def _qualquer(_usuario: Any) -> bool:
    return True


def _comissao(usuario: Any) -> bool:
    return is_member(usuario, ['Diretoria', 'Admin'])


def _credito(usuario: Any) -> bool:
    return bool(getattr(usuario, 'autorizar_analise_credito_wpp', False) or getattr(usuario, 'is_superuser', False))


def _inclusao(usuario: Any) -> bool:
    return bool(getattr(usuario, 'autorizar_inclusao_wpp', False) or getattr(usuario, 'is_superuser', False))


_PERMISSOES: dict[str, Callable[[Any], bool]] = {
    'autenticado': _qualquer,
    'comissao': _comissao,
    'credito': _credito,
    'inclusao': _inclusao,
}


REGISTRY: tuple[ComandoDef, ...] = (
    ComandoDef('MENU', 'Menu', 'Consultas', '', 'nenhum', 'SYNC', ('autenticado',), 'ativo', 'Lista os comandos disponíveis.', 'MENU'),
    ComandoDef('DFV', 'DFV', 'Consultas', 'CEP', 'cep', 'ASYNC', ('autenticado',), 'ativo', 'Fachadas do CEP no Power BI.', 'DFV'),
    ComandoDef('LINK_DFV', 'Link DFV', 'Consultas', '', 'nenhum', 'SYNC', ('autenticado',), 'ativo', 'Abre o painel completo do DFV.', 'LINK_DFV'),
    ComandoDef('CDOE', 'CDOE', 'Consultas', 'Código do CDO e UF', 'texto', 'ASYNC', ('autenticado',), 'ativo', 'Endereços pelo código do CDO.', 'CDOE'),
    ComandoDef('VIABILIDADE', 'Viabilidade', 'Consultas', 'CEP e número', 'texto', 'ASYNC', ('autenticado',), 'ativo', 'Viabilidade por CEP e número.', 'VIABILIDADE'),
    ComandoDef('STATUS', 'Status', 'Consultas', 'O.S., pedido ou CPF', 'os', 'SYNC', ('autenticado',), 'ativo', 'Status da venda na esteira do Fhub.', 'STATUS'),
    ComandoDef('FATURA', 'Fatura', 'Consultas', 'CPF, contrato ou O.S.', 'cpf', 'SYNC', ('autenticado',), 'ativo', 'Faturas já registradas no Fhub.', 'FATURA'),
    ComandoDef('ANDAMENTO', 'Andamento', 'Consultas', '', 'nenhum', 'SYNC', ('autenticado',), 'ativo', 'Agendamentos de hoje na esteira.', 'ANDAMENTO'),
    ComandoDef('PEDIDO', 'Pedido', 'Vendas/Operação', 'O.S., pedido ou CPF', 'os', 'SYNC', ('autenticado',), 'ativo', 'Pedido localizado na base do Fhub.', 'PEDIDO'),
    ComandoDef('STATUS_ONLINE', 'Status online', 'Consultas', 'O.S., pedido ou CPF', 'os', 'ASYNC', ('autenticado',), 'em_breve', 'Consulta ao vivo no PAP.', 'STATUS_ONLINE'),
    ComandoDef('PEDIDO_ONLINE', 'Pedido online', 'Vendas/Operação', 'O.S., pedido ou CPF', 'os', 'ASYNC', ('autenticado',), 'em_breve', 'Pedido ao vivo no PAP.', 'PEDIDO_ONLINE'),
    ComandoDef('APOIA', 'Material / Apoia', 'Materiais/IA', 'Palavra-chave', 'texto', 'SYNC', ('autenticado',), 'ativo', 'Busca materiais do Apoia.', 'APOIA'),
    ComandoDef('IA', 'Dúvida', 'Materiais/IA', 'Sua pergunta', 'texto', 'ASYNC', ('autenticado',), 'ativo', 'Dúvida na base de conhecimento da empresa.', 'IA'),
    ComandoDef('COMISSAO', 'Comissão', 'Vendas/Operação', '', 'nenhum', 'SYNC', ('comissao',), 'ativo', 'Resumo do comissionamento do mês.', 'COMISSAO'),
    ComandoDef('INCLUSAO', 'Inclusão', 'Consultas', 'CEP', 'cep', 'ASYNC', ('inclusao',), 'em_breve', 'Solicitação de viabilidade. Disponível na Fase 2.'),
    ComandoDef('CONTA', 'Conta', 'Consultas', 'CPF', 'cpf', 'ASYNC', ('autenticado',), 'em_breve', '2ª via no site da Nio. Disponível na Fase 2.'),
    ComandoDef('CREDITO', 'Crédito', 'Vendas/Operação', 'CPF', 'cpf', 'ASYNC', ('credito',), 'em_breve', 'Análise de crédito no PAP. Disponível na Fase 2.'),
    ComandoDef('BIO', 'Bio', 'Vendas/Operação', 'CPF', 'cpf', 'ASYNC', ('autenticado',), 'em_breve', 'Biometria no Br Pronto. Disponível na Fase 2.'),
    ComandoDef('VENDER', 'Vender', 'Vendas/Operação', '', 'nenhum', 'ASYNC', ('autenticado',), 'em_breve', 'Venda assistida. Disponível na Fase 2.'),
    ComandoDef('NOVA_VENDA', 'Nova Venda', 'Vendas/Operação', '', 'nenhum', 'SYNC', ('autenticado',), 'em_breve', 'Cadastro de venda pelo assistente. Disponível na Fase 2.'),
    ComandoDef('ROUBO', 'Roubo', 'Vendas/Operação', 'CPF ou O.S.', 'texto', 'SYNC', ('autenticado',), 'em_breve', 'Alerta de roubo. Disponível na Fase 2.'),
)


def obter_comando(codigo: str) -> ComandoDef | None:
    for item in REGISTRY:
        if item.codigo == codigo:
            return item
    return None


def usuario_pode(usuario: Any, comando: ComandoDef) -> bool:
    return all(_PERMISSOES[nome](usuario) for nome in comando.permissoes_permitidas)


def comandos_visiveis(usuario: Any) -> list[ComandoDef]:
    return [item for item in REGISTRY if usuario_pode(usuario, item)]


_CONSULTAS_PAP = {'CREDITO', 'STATUS_ONLINE', 'PEDIDO_ONLINE'}


def serializar_comando(
    comando: ComandoDef,
    *,
    vender_ativo: bool = False,
    consultas_pap_ativas: bool = False,
) -> dict[str, Any]:
    status = comando.status
    descricao = comando.descricao
    if comando.codigo == 'VENDER' and vender_ativo:
        status = 'ativo'
        descricao = 'Venda assistida pelo navegador, com confirmação do cliente.'
    if comando.codigo in _CONSULTAS_PAP and consultas_pap_ativas:
        status = 'ativo'
        descricoes = {
            'CREDITO': 'Análise de crédito ao vivo no PAP.',
            'STATUS_ONLINE': 'Status do pedido consultado ao vivo no PAP.',
            'PEDIDO_ONLINE': 'Pedido consultado ao vivo no PAP.',
        }
        descricao = descricoes[comando.codigo]
    return {
        'codigo': comando.codigo,
        'titulo': comando.titulo,
        'categoria': comando.categoria,
        'placeholder_input': comando.placeholder_input,
        'exige_input': comando.exige_input,
        'modo': comando.modo,
        'status': status,
        'descricao': descricao,
    }
