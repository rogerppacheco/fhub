"""
Regras de cobrança usadas pelo onboarding.
"""
from decimal import Decimal

from django.utils import timezone

from tenants.matriz import MATRIZ_SLUG

from .models import Assinatura, Plano

# O plano padrão é identificado pelo nome. Preço e limite abaixo valem apenas
# quando ele é criado pela primeira vez; depois são editados no admin.
PLANO_PADRAO_NOME = 'Padrão'
PLANO_PADRAO_VALORES_INICIAIS = {
    'preco_mensal': Decimal('0.00'),
    'max_usuarios': 10,
}


def obter_plano_padrao():
    """Retorna o plano atribuído às empresas novas, criando-o se ainda não existir."""
    plano, _ = Plano.objects.get_or_create(
        nome=PLANO_PADRAO_NOME,
        defaults=PLANO_PADRAO_VALORES_INICIAIS,
    )
    return plano


def criar_assinatura_inicial(empresa):
    """
    Cria a assinatura de uma empresa recém-criada, aguardando o primeiro pagamento.

    A Empresa Matriz é a dona da plataforma e não paga a si mesma: a assinatura
    dela já nasce ativa (a migração 0002 faz o mesmo para a Matriz já existente).
    """
    eh_matriz = empresa.slug == MATRIZ_SLUG
    return Assinatura.objects.create(
        empresa=empresa,
        plano=obter_plano_padrao(),
        status=Assinatura.Status.ACTIVE if eh_matriz else Assinatura.Status.PENDING_PAYMENT,
        data_vencimento=timezone.localdate(),
    )
