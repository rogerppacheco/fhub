"""
Paywall: bloqueia a empresa sem assinatura em dia.

Roda logo depois do ``TenantMiddleware`` e só atua quando há empresa resolvida
(``request.empresa``), informada no slug ou implícita pelo usuário. Bloqueiam os
status ``pending_payment``, ``past_due`` e ``canceled`` e a falta de assinatura.

Usuários globais (superusuário ou sem empresa — a Diretoria Fhub) nunca são
bloqueados: precisam entrar na empresa inadimplente para dar suporte. Como este
middleware roda antes do DRF, o usuário é identificado aqui mesmo, pelo token JWT
ou pela sessão, e só quando a assinatura está bloqueada.
"""
from django.conf import settings
from django.http import JsonResponse

from tenants.auth import identificar_usuario
from tenants.middleware import PUBLIC_PATHS, caminho_casa
from tenants.utils import eh_usuario_global

from .models import Assinatura

# Rotas que continuam acessíveis com a assinatura bloqueada. Um padrão terminado
# em "/" é prefixo; os demais são caminhos exatos.
EXEMPT_BILLING_PATHS = (
    # Admin global, infraestrutura, autenticação, webhooks e links públicos
    *PUBLIC_PATHS,
    # Cobrança: consulta da assinatura e do link de pagamento
    '/api/billing/',
)


class BillingMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        empresa = getattr(request, 'empresa', None)
        if empresa is not None and not self._isenta(request.path_info):
            status = (
                Assinatura.objects.filter(empresa_id=empresa.pk)
                .values_list('status', flat=True)
                .first()
            )
            if Assinatura.status_bloqueia(status) and not eh_usuario_global(
                identificar_usuario(request)
            ):
                return JsonResponse(
                    {
                        'detail': 'A assinatura desta empresa não está ativa.',
                        'code': 'payment_required',
                        'subscription_status': status,
                    },
                    status=402,
                )
        return self.get_response(request)

    @staticmethod
    def _isenta(path):
        return caminho_casa(path, getattr(settings, 'EXEMPT_BILLING_PATHS', EXEMPT_BILLING_PATHS))
