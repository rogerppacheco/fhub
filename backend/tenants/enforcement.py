"""
Verificação central de tenant para todas as views do DRF.

Quase todas as views herdadas declaram ``permission_classes`` próprias, o que
anula o padrão global do DRF. Para não depender de cada view, ``instalar()``
embrulha ``APIView.check_permissions``: ``IsTenantMember`` roda antes das
permissões declaradas, seja qual for a view.

Ficam de fora apenas as rotas públicas (``PUBLIC_PATHS``): login, webhooks e links
públicos precisam responder a chamadas anônimas mesmo quando o cliente envia o
slug de uma empresa. Nas rotas herdadas (``LEGACY_UNSCOPED_PATHS``) sem empresa
resolvida não há o que conferir e ``IsTenantMember`` libera; havendo empresa —
informada no slug ou implícita pelo usuário —, o vínculo é sempre exigido.
"""
from functools import wraps

from rest_framework.views import APIView

from .middleware import caminho_publico
from .permissions import IsTenantMember

_MARCA = '_tenants_verificacao_central'


def verificar_tenant(view, request):
    """Recusa a requisição (401 ou 403) se o usuário não pertence à empresa dela."""
    if caminho_publico(request.path_info):
        return
    permissao = IsTenantMember()
    if not permissao.has_permission(request, view):
        view.permission_denied(request, message=permissao.message, code='tenant_forbidden')


def instalar():
    """Embrulha ``APIView.check_permissions``. Idempotente."""
    original = APIView.check_permissions
    if getattr(original, _MARCA, False):
        return

    @wraps(original)
    def check_permissions(self, request):
        verificar_tenant(self, request)
        return original(self, request)

    setattr(check_permissions, _MARCA, True)
    APIView.check_permissions = check_permissions
