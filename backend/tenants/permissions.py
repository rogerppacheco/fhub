"""
Autorização de acesso ao tenant.

O ``TenantMiddleware`` apenas identifica a empresa da requisição. Esta permissão
confere se o usuário autenticado pode operar nessa empresa, impedindo que um
usuário da empresa A envie o slug da empresa B.
"""
from rest_framework.permissions import BasePermission

from .middleware import exige_tenant
from .utils import eh_usuario_global


class IsTenantMember(BasePermission):
    message = 'Você não tem acesso a esta empresa.'

    def has_permission(self, request, view):
        empresa = getattr(request, 'empresa', None)

        if empresa is None:
            # Sem empresa resolvida, só passam as rotas que não exigem tenant
            # (públicas e APIs herdadas ainda não migradas).
            return not exige_tenant(request.path_info)

        usuario = request.user
        if not (usuario and usuario.is_authenticated):
            return False

        # Usuário global da plataforma (Diretoria Fhub): acessa qualquer empresa.
        if eh_usuario_global(usuario):
            return True

        return usuario.empresa_id == empresa.pk


class SomenteDiretoria(BasePermission):
    """
    Só a Diretoria Fhub (usuário global). Protege a gestão da plataforma, que
    alcança todas as empresas: administrador de empresa — inclusive da Matriz —
    não entra.
    """

    message = 'Apenas a Diretoria Fhub tem acesso a este recurso.'

    def has_permission(self, request, view):
        return eh_usuario_global(request.user)
