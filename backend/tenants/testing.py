"""
Apoio a testes de rotas que exigem tenant.

Os testes herdados chamam a API sem informar empresa. Quando a rota de um módulo
sai da dispensa de tenant, o teste dela passa a operar na Empresa Matriz — a dona
dos dados herdados — chamando ``operar_na_matriz(self.client)`` no ``setUp``.
"""
from django.utils import timezone

from billing.models import Assinatura
from billing.services import obter_plano_padrao

from .matriz import obter_ou_criar_matriz
from .models import Empresa


def ativar_empresa_matriz():
    """Garante a Empresa Matriz com assinatura ativa (fora do paywall) e a retorna."""
    matriz = obter_ou_criar_matriz(Empresa)
    Assinatura.objects.update_or_create(
        empresa=matriz,
        defaults={
            'plano': obter_plano_padrao(),
            'status': Assinatura.Status.ACTIVE,
            'data_vencimento': timezone.localdate(),
        },
    )
    return matriz


def operar_na_matriz(client):
    """Faz ``client`` enviar o slug da Empresa Matriz em todas as requisições."""
    matriz = ativar_empresa_matriz()
    client.defaults['HTTP_X_TENANT_SLUG'] = matriz.slug
    return matriz
