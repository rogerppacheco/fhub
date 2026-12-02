"""
Onboarding automático: ao criar uma ``Empresa``, cria a assinatura inicial e o
usuário Gestor dela.
"""
import logging
import secrets
from dataclasses import dataclass
from functools import partial

from django.contrib.auth import get_user_model
from django.db import transaction
from django.db.models.signals import post_save
from django.dispatch import receiver

from billing.services import criar_assinatura_inicial
from usuarios.models import Perfil

from .models import Empresa
from .utils import tenant_context

logger = logging.getLogger(__name__)

PERFIL_GESTOR_COD = 'gestor'
PERFIL_GESTOR_NOME = 'Gestor'


@dataclass(frozen=True)
class AcessoInicial:
    """Usuário e senha temporária do gestor, para entregar a quem vai usá-los."""

    username: str
    senha: str


def gerar_senha_segura():
    """Senha aleatória de 16 caracteres (96 bits) gerada com ``secrets``."""
    return secrets.token_urlsafe(12)


def obter_perfil_gestor():
    """Retorna o perfil Gestor, criando-o se ainda não existir."""
    perfil = (
        Perfil.objects.filter(cod_perfil=PERFIL_GESTOR_COD).first()
        or Perfil.objects.filter(nome__iexact=PERFIL_GESTOR_NOME).first()
    )
    if perfil is None:
        perfil = Perfil.objects.create(
            cod_perfil=PERFIL_GESTOR_COD,
            nome=PERFIL_GESTOR_NOME,
            descricao='Gestor da empresa (administrador do tenant).',
        )
    return perfil


def _username_disponivel(base):
    Usuario = get_user_model()
    username = base
    sequencia = 2
    while Usuario.objects.filter(username=username).exists():
        username = f'{base}-{sequencia}'
        sequencia += 1
    return username


def enviar_email_onboarding(usuario, empresa, senha):
    """
    Envio do e-mail de boas-vindas ao gestor.

    Por enquanto apenas registra o evento. A senha não vai para o log: quem cria
    a empresa a recebe em ``empresa.acesso_inicial`` e a entrega ao gestor.
    """
    logger.info(
        'Acesso inicial criado para o gestor %s (empresa %s)',
        usuario.username,
        empresa.slug,
    )


@receiver(post_save, sender=Empresa, dispatch_uid='tenants.onboarding_empresa')
def onboarding_empresa(sender, instance, created, raw=False, **kwargs):
    # raw=True: carga de fixture (loaddata), que já traz os usuários prontos.
    if not created or raw:
        return

    # Toda empresa nasce com assinatura aguardando pagamento, no plano padrão.
    criar_assinatura_inicial(instance)

    Usuario = get_user_model()
    senha = gerar_senha_segura()
    # Usuario.save() vincula o usuário novo à empresa do contexto. O gestor pertence
    # à empresa recém-criada, não à empresa em que a requisição atual esteja operando.
    with tenant_context(instance):
        gestor = Usuario.objects.create_user(
            username=_username_disponivel(f'gestor.{instance.slug}'),
            password=senha,
            first_name='Gestor',
            last_name=instance.nome[:150],
            perfil=obter_perfil_gestor(),
            empresa=instance,
            obriga_troca_senha=True,
        )

    # A senha só existe em texto aqui. Fica na instância, e não no banco nem no
    # log, para quem criou a empresa mostrá-la uma única vez (tenants.plataforma).
    instance.acesso_inicial = AcessoInicial(username=gestor.username, senha=senha)

    # O "e-mail" só sai depois que a criação da empresa e do gestor for confirmada no banco.
    transaction.on_commit(partial(enviar_email_onboarding, gestor, instance, senha))
