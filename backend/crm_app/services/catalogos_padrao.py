"""
Catálogos padrão da Empresa Matriz.

A Matriz é o molde: toda empresa nova nasce com cópia dos catálogos dela (ver
``catalogos_iniciais``). Aqui fica a lista mínima que as automações herdadas
procuram pelo nome — importação da OSAB, sincronização com o PAP, auditoria,
reemissão e comissionamento. Sem esses registros elas não falham: simplesmente
deixam de agir, o que é mais difícil de perceber.

Só entra na lista o nome que o código procura. O que é próprio de cada operação
(motivos de pendência numerados da operadora, status de Qualidade, portfólio de
operadoras e planos) fica para cada empresa cadastrar.
"""
from dataclasses import dataclass

from django.db import transaction

from crm_app.models import FormaPagamento, MotivoPendencia, StatusCRM
from tenants.matriz import buscar_matriz

ABERTO = 'ABERTO'
FECHADO = 'FECHADO'

# (nome, tipo, estado, cor). Os nomes ficam em maiúsculas porque parte das buscas
# herdadas compara o texto exato (ex.: ``nome="SEM TRATAMENTO"``).
#
# Estado na Esteira: ABERTO mantém a venda na fila de acompanhamento e nas
# consultas automáticas ao PAP. Estado no Tratamento: FECHADO tira a venda da
# fila de auditoria. Na dúvida o status nasce ABERTO, para nada sumir das filas.
STATUS_PADRAO: tuple[tuple[str, str, str | None, str], ...] = (
    ('SEM TRATAMENTO', 'Tratamento', ABERTO, '#6C757D'),
    ('AUDITADA', 'Tratamento', ABERTO, '#0DCAF0'),
    ('REPROVADO CARTÃO DE CRÉDITO', 'Tratamento', ABERTO, '#D63384'),
    ('CADASTRADA', 'Tratamento', FECHADO, '#198754'),
    ('DUPLICIDADE', 'Tratamento', FECHADO, '#DC3545'),
    ('DESISTÊNCIA CLIENTE', 'Tratamento', FECHADO, '#B02A37'),
    ('AGENDADO', 'Esteira', ABERTO, '#0D6EFD'),
    ('PENDENCIADA', 'Esteira', ABERTO, '#F59E0B'),
    ('AGUARDANDO PAGAMENTO', 'Esteira', ABERTO, '#FD7E14'),
    ('DRAFT', 'Esteira', ABERTO, '#6C757D'),
    ('NÃO CONSTA NA OSAB', 'Esteira', ABERTO, '#6F42C1'),
    ('REPROVADO CARTÃO DE CRÉDITO', 'Esteira', ABERTO, '#D63384'),
    ('INSTALADA', 'Esteira', FECHADO, '#198754'),
    ('INSTALADA OUTRO PDV', 'Esteira', FECHADO, '#20C997'),
    ('CANCELADA', 'Esteira', FECHADO, '#DC3545'),
    # O comissionamento não usa o estado: só o nome.
    ('PENDENTE', 'Comissionamento', None, '#F59E0B'),
    ('PAGO', 'Comissionamento', None, '#198754'),
)

# Os relatórios reconhecem o débito automático por "DÉBITO" no nome e o cartão por
# "CARTÃO"/"CRÉDITO"; a sincronização com o PAP procura por "BOLE" e "DACC".
FORMAS_DE_PAGAMENTO_PADRAO: tuple[str, ...] = (
    'Boleto',
    'Cartão de Crédito',
    'Débito Automático (DACC)',
)

# (nome, tipo de pendência). São os dois motivos que a importação da OSAB aplica
# por conta própria.
MOTIVOS_DE_PENDENCIA_PADRAO: tuple[tuple[str, str], ...] = (
    ('VALIDAR OSAB', 'Operacional'),
    ('APROVISIONAMENTO S/ DATA', 'Sistêmica'),
)


class MatrizInexistente(Exception):
    """A Empresa Matriz ainda não foi criada neste banco."""


@dataclass(frozen=True)
class ItemDoCatalogo:
    catalogo: str
    descricao: str
    ja_existia: bool


@transaction.atomic
def semear_catalogos_da_matriz(aplicar: bool = False) -> list[ItemDoCatalogo]:
    """
    Cria na Empresa Matriz os registros padrão que ela ainda não tem.

    Nunca altera nem apaga o que já existe: quem renomeou ou recoloriu um status
    fica com a sua versão. Com ``aplicar=False`` só relata o que faria.
    """
    matriz = buscar_matriz()
    if matriz is None:
        raise MatrizInexistente('A Empresa Matriz não existe neste banco.')

    itens: list[ItemDoCatalogo] = []

    for nome, tipo, estado, cor in STATUS_PADRAO:
        existe = StatusCRM.all_objects.filter(empresa=matriz, nome__iexact=nome, tipo=tipo).exists()
        if aplicar and not existe:
            StatusCRM.all_objects.create(empresa=matriz, nome=nome, tipo=tipo, estado=estado, cor=cor)
        situacao = {ABERTO: 'aberto', FECHADO: 'fechado'}.get(estado, 'sem estado')
        itens.append(ItemDoCatalogo('Status', f'{nome} ({tipo}, {situacao})', existe))

    for nome in FORMAS_DE_PAGAMENTO_PADRAO:
        existe = FormaPagamento.all_objects.filter(empresa=matriz, nome__iexact=nome).exists()
        if aplicar and not existe:
            FormaPagamento.all_objects.create(empresa=matriz, nome=nome)
        itens.append(ItemDoCatalogo('Forma de pagamento', nome, existe))

    for nome, tipo_pendencia in MOTIVOS_DE_PENDENCIA_PADRAO:
        existe = MotivoPendencia.all_objects.filter(empresa=matriz, nome__iexact=nome).exists()
        if aplicar and not existe:
            MotivoPendencia.all_objects.create(empresa=matriz, nome=nome, tipo_pendencia=tipo_pendencia)
        itens.append(ItemDoCatalogo('Motivo de pendência', f'{nome} ({tipo_pendencia})', existe))

    return itens
