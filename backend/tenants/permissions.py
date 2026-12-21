"""
Autorização de acesso ao tenant.

O ``TenantMiddleware`` apenas identifica a empresa da requisição. Esta permissão
confere se o usuário autenticado pode operar nessa empresa, impedindo que um
usuário da empresa A envie o slug da empresa B — e restringindo tokens de
Impersonation exclusivamente ao tenant alvo.
"""
from rest_framework.permissions import BasePermission

from .middleware import exige_tenant
from .platform_permissions import eh_platform_admin, obter_impersonation_da_requisicao
from .utils import eh_usuario_global


class IsTenantMember(BasePermission):
    message = 'Você não tem acesso a esta empresa.'

    def has_permission(self, request, view):
        empresa = getattr(request, 'empresa', None)

        if empresa is None:
            # Sem empresa resolvida, só passam as rotas que não exigem tenant
            # (públicas, plataforma e APIs herdadas ainda não migradas).
            return not exige_tenant(request.path_info)

        usuario = request.user
        if not (usuario and usuario.is_authenticated):
            return False

        # Sessão temporária de Impersonation: só pode operar no tenant alvo do token.
        impersonation = obter_impersonation_da_requisicao(request)
        if impersonation is not None:
            return impersonation.get('empresa_id') == empresa.pk

        # Usuário global da plataforma (Admin ou Suporte): acessa qualquer empresa.
        if eh_usuario_global(usuario):
            return True

        return usuario.empresa_id == empresa.pk


class SomenteDiretoria(BasePermission):
    """
    Só administradores da plataforma (``PLATFORM_ADMIN`` / Diretoria Fhub).
    Mantido por compatibilidade com ``/api/plataforma/``.
    """

    message = 'Apenas a Diretoria Fhub tem acesso a este recurso.'

    def has_permission(self, request, view):
        if obter_impersonation_da_requisicao(request) is not None:
            return False
        return eh_platform_admin(request.user)
