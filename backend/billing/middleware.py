"""
Paywall: bloqueia a empresa sem assinatura em dia.

Roda logo depois do ``TenantMiddleware`` e só atua quando há empresa resolvida
(``request.empresa``), informada no slug ou implícita pelo usuário.

Regras de bloqueio (HTTP 402 Payment Required):
- ``trial`` e ``active``: liberados.
- ``past_due``: liberado enquanto estiver dentro de ``dias_carencia``; após
  expirar (ou com ``dias_carencia == 0``), bloqueado.
- ``suspended``, ``canceled``, ``pending_payment`` ou ausência de assinatura:
  bloqueados imediatamente.

Equipe da plataforma (``PLATFORM_ADMIN`` / ``PLATFORM_SUPPORT``) e sessões de
Impersonation nunca são bloqueadas: precisam entrar na empresa inadimplente
para prestar suporte. Rotas de autenticação, faturamento/pagamento e suporte
permanecem acessíveis.
"""
from django.conf import settings
from django.http import JsonResponse

from tenants.auth import identificar_usuario
from tenants.middleware import PLATFORM_PATHS, PUBLIC_PATHS, caminho_casa
from tenants.platform_permissions import obter_impersonation_da_requisicao
from tenants.utils import eh_usuario_global

from .models import Assinatura

# Rotas que continuam acessíveis com a assinatura bloqueada. Um padrão terminado
# em "/" é prefixo; os demais são caminhos exatos.
EXEMPT_BILLING_PATHS = (
    # Admin global, infraestrutura, autenticação, webhooks e links públicos
    *PUBLIC_PATHS,
    # Control Plane da plataforma
    *PLATFORM_PATHS,
    # Cobrança: consulta da assinatura, checkout Stripe, portal e webhooks
    '/api/billing/',
    # Suporte: endpoint futuro/eventual de abertura de chamado
    '/api/suporte/',
    '/api/support/',
)


class BillingMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        empresa = getattr(request, 'empresa', None)
        if empresa is not None and not self._isenta(request.path_info):
            assinatura = (
                Assinatura.objects.filter(empresa_id=empresa.pk)
                .only('status', 'dias_carencia', 'past_due_since', 'data_vencimento')
                .first()
            )
            status = assinatura.status if assinatura is not None else None
            bloqueada = assinatura is None or assinatura.bloqueia_acesso()
            if bloqueada and not self._usuario_isento(request):
                return JsonResponse(
                    {
                        'detail': 'A assinatura desta empresa não está ativa.',
                        'code': 'payment_required',
                        'subscription_status': status,
                        'tenant_slug': empresa.slug,
                        'billing_url': f'/t/{empresa.slug}/meu-plano',
                    },
                    status=402,
                )
        return self.get_response(request)

    @staticmethod
    def _usuario_isento(request) -> bool:
        if eh_usuario_global(identificar_usuario(request)):
            return True
        return obter_impersonation_da_requisicao(request) is not None

    @staticmethod
    def _isenta(path):
        return caminho_casa(path, getattr(settings, 'EXEMPT_BILLING_PATHS', EXEMPT_BILLING_PATHS))
