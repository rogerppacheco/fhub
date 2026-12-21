"""
Gestão da plataforma pela Diretoria Fhub: empresas e assinaturas.

As views validam a entrada (``tenants.serializers``) e chamam estas funções, que
concentram o que é gravado. Nada aqui depende da empresa do contexto: ``Empresa``,
``Assinatura`` e ``Usuario`` não usam o ``TenantManager``.
"""
import logging
import re
from typing import Any

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models import Count, OuterRef, Q, QuerySet, Subquery

from billing.services import criar_assinatura_inicial

from .models import Empresa
from .signals import PERFIL_GESTOR_COD, PERFIL_GESTOR_NOME, AcessoInicial, gerar_senha_segura

logger = logging.getLogger(__name__)

# Campo da requisição -> campo de ``Assinatura``.
CAMPOS_DA_ASSINATURA = {
    'assinatura_status': 'status',
    'assinatura_plano': 'plano',
    'assinatura_vencimento': 'data_vencimento',
}
CAMPOS_DA_EMPRESA = ('nome', 'cnpj', 'email_financeiro', 'ativo')

# Doze caracteres (letras e dígitos, no formato alfanumérico em vigor desde 2026)
# e dois dígitos verificadores.
_CNPJ_RE = re.compile(r'^[0-9A-Z]{12}\d{2}$')


class CnpjInvalido(ValueError):
    """O texto informado não é um CNPJ."""


class SemGestorPendente(Exception):
    """A empresa não tem gestor que ainda precise definir a própria senha."""


def _digito_do_cnpj(base: str) -> str:
    # Módulo 11 com pesos de 2 a 9 da direita para a esquerda. Cada caractere vale
    # o código ASCII menos 48: os dígitos valem eles mesmos e "A" vale 17.
    soma = sum((ord(caractere) - 48) * (2 + posicao % 8) for posicao, caractere in enumerate(reversed(base)))
    resto = soma % 11
    return '0' if resto < 2 else str(11 - resto)


def normalizar_cnpj(valor: str) -> str:
    """
    CNPJ com a pontuação padrão (``00.000.000/0000-00``); vazio continua vazio.

    Levanta ``CnpjInvalido`` se o tamanho ou os dígitos verificadores não conferem.
    """
    limpo = re.sub(r'[\s./-]', '', valor or '').upper()
    if not limpo:
        return ''
    if not _CNPJ_RE.match(limpo):
        raise CnpjInvalido(valor)
    primeiro = _digito_do_cnpj(limpo[:12])
    if limpo[12:] != primeiro + _digito_do_cnpj(limpo[:12] + primeiro):
        raise CnpjInvalido(valor)
    return f'{limpo[:2]}.{limpo[2:5]}.{limpo[5:8]}/{limpo[8:12]}-{limpo[12:]}'


def _gestores_sem_senha_propria() -> QuerySet:
    """Gestores ativos que ainda entram com senha temporária (troca obrigatória pendente)."""
    return (
        get_user_model()
        .objects.filter(is_active=True, obriga_troca_senha=True)
        .filter(Q(perfil__cod_perfil=PERFIL_GESTOR_COD) | Q(perfil__nome__iexact=PERFIL_GESTOR_NOME))
        .order_by('pk')
    )


def listar_empresas() -> QuerySet[Empresa]:
    """
    Todas as empresas, ativas e inativas, com o que a tela da Diretoria mostra:
    assinatura e plano, usuários ativos e o gestor que ainda não definiu a senha.
    """
    gestor_pendente = _gestores_sem_senha_propria().filter(empresa=OuterRef('pk')).values('username')[:1]
    return (
        Empresa.objects.select_related('assinatura__plano')
        .annotate(
            usuarios_ativos=Count('usuarios', filter=Q(usuarios__is_active=True)),
            gestor_pendente=Subquery(gestor_pendente),
        )
        .order_by('nome', 'pk')
    )


@transaction.atomic
def criar_empresa(
    *,
    nome: str,
    slug: str,
    cnpj: str = '',
    email_financeiro: str | None = None,
    assinatura_status: str | None = None,
    autor: Any = None,
) -> tuple[Empresa, AcessoInicial]:
    """
    Cria a empresa e devolve o acesso inicial do gestor dela.

    A assinatura, o gestor e os cadastros iniciais nascem no onboarding
    (``tenants.signals`` e ``crm_app.signals``), disparado pela criação.
    """
    empresa = Empresa.objects.create(
        nome=nome,
        slug=slug,
        cnpj=cnpj,
        email_financeiro=(email_financeiro or None),
    )
    if assinatura_status and assinatura_status != empresa.assinatura.status:
        empresa.assinatura.status = assinatura_status
        empresa.assinatura.save(update_fields=['status'])
    logger.info('Empresa %s criada por %s', empresa.slug, getattr(autor, 'username', None))
    return empresa, empresa.acesso_inicial


@transaction.atomic
def alterar_empresa(empresa: Empresa, dados: dict[str, Any], autor: Any = None) -> Empresa:
    """Aplica em ``empresa`` e na assinatura dela os campos presentes em ``dados`` (já validados)."""
    da_empresa = [campo for campo in CAMPOS_DA_EMPRESA if campo in dados]
    for campo in da_empresa:
        setattr(empresa, campo, dados[campo])
    if da_empresa:
        empresa.save(update_fields=[*da_empresa, 'atualizado_em'])

    da_assinatura = {
        destino: dados[origem] for origem, destino in CAMPOS_DA_ASSINATURA.items() if origem in dados
    }
    if da_assinatura:
        # Empresa que ficou sem assinatura (apagada pelo admin) ganha uma antes da alteração.
        assinatura = getattr(empresa, 'assinatura', None) or criar_assinatura_inicial(empresa)
        for campo, valor in da_assinatura.items():
            setattr(assinatura, campo, valor)
        assinatura.save(update_fields=list(da_assinatura))

    logger.info(
        'Empresa %s alterada por %s: %s',
        empresa.slug,
        getattr(autor, 'username', None),
        ', '.join([*da_empresa, *da_assinatura]),
    )
    return empresa


@transaction.atomic
def renovar_acesso_inicial(empresa: Empresa, autor: Any = None) -> AcessoInicial:
    """
    Gera outra senha temporária para o gestor que ainda não definiu a própria.

    Serve para quando a senha mostrada na criação da empresa se perdeu. Quem já
    definiu a senha não é alcançado: levanta ``SemGestorPendente``.
    """
    gestor = _gestores_sem_senha_propria().filter(empresa=empresa).first()
    if gestor is None:
        raise SemGestorPendente(empresa.slug)
    senha = gerar_senha_segura()
    gestor.set_password(senha)
    gestor.save(update_fields=['password'])
    logger.info(
        'Acesso inicial do gestor %s (empresa %s) renovado por %s',
        gestor.username,
        empresa.slug,
        getattr(autor, 'username', None),
    )
    return AcessoInicial(username=gestor.username, senha=senha)
