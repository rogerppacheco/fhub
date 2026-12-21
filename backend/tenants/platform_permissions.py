"""
RBAC da camada de Gestão SaaS (Control Plane) e trilha de auditoria.

Papéis de plataforma são independentes dos perfis/grupos internos do CRM de cada tenant:
- ``PLATFORM_ADMIN``: controle total sobre tenants, planos, financeiro/Stripe e equipe.
- ``PLATFORM_SUPPORT``: suporte operacional (visualiza tenants/status sem dados financeiros,
  reseta senha/desbloqueia usuários de clientes, consulta logs e usa Impersonation).
"""
from typing import Any

from rest_framework.permissions import BasePermission

from .models import Empresa, PlatformAuditLog

PLATFORM_ADMIN = 'PLATFORM_ADMIN'
PLATFORM_SUPPORT = 'PLATFORM_SUPPORT'
PLATFORM_ROLES = (PLATFORM_ADMIN, PLATFORM_SUPPORT)


def extrair_ip(request) -> str | None:
    if request is None:
        return None
    forwarded = request.META.get('HTTP_X_FORWARDED_FOR')
    if forwarded:
        ip = forwarded.split(',')[0].strip()
        if ip:
            return ip
    return request.META.get('REMOTE_ADDR') or None


def obter_papel_plataforma(usuario: Any) -> str | None:
    """
    Retorna ``PLATFORM_ADMIN``, ``PLATFORM_SUPPORT`` ou ``None``.

    Usuários globais legados (``is_superuser`` ou sem ``empresa_id``) sem
    ``platform_role`` explícito mantêm equivalência a ``PLATFORM_ADMIN`` por
    compatibilidade com a Diretoria Fhub. Usuários vinculados a uma empresa sem
    ``platform_role`` nunca têm papel de plataforma.
    """
    if usuario is None or not getattr(usuario, 'is_authenticated', False):
        return None
    role = getattr(usuario, 'platform_role', None)
    if role in PLATFORM_ROLES:
        return role
    if getattr(usuario, 'is_superuser', False) or getattr(usuario, 'empresa_id', None) is None:
        return PLATFORM_ADMIN
    return None


def eh_platform_admin(usuario: Any) -> bool:
    return obter_papel_plataforma(usuario) == PLATFORM_ADMIN


def eh_platform_support(usuario: Any) -> bool:
    return obter_papel_plataforma(usuario) == PLATFORM_SUPPORT


def eh_platform_staff(usuario: Any) -> bool:
    return obter_papel_plataforma(usuario) in PLATFORM_ROLES


def extrair_impersonation_do_token(token: Any) -> dict[str, Any] | None:
    """Extrai metadados de Impersonation de um token SimpleJWT validado, se presentes."""
    if token is None:
        return None
    try:
        ativo = bool(token.get('impersonation'))
    except Exception:
        return None
    if not ativo:
        return None
    return {
        'ativo': True,
        'impersonation_id': token.get('impersonation_id'),
        'impersonated_by': token.get('impersonated_by'),
        'impersonated_by_username': token.get('impersonated_by_username'),
        'impersonated_role': token.get('impersonated_role'),
        'empresa_id': token.get('impersonated_tenant_id'),
        'empresa_slug': token.get('impersonated_tenant_slug'),
        'empresa_nome': token.get('impersonated_tenant_nome'),
        'exp': token.get('exp'),
    }


def obter_impersonation_da_requisicao(request) -> dict[str, Any] | None:
    """Retorna os metadados de Impersonation da requisição DRF/Django, ou ``None``."""
    cached = getattr(request, '_tenants_impersonation', False)
    if cached is not False:
        return cached
    info = extrair_impersonation_do_token(getattr(request, 'auth', None))
    if info is None:
        from .auth import identificar_token

        info = extrair_impersonation_do_token(identificar_token(request))
    setattr(request, '_tenants_impersonation', info)
    return info


def registrar_audit_log(
    *,
    acao: str,
    usuario: Any = None,
    tenant_alvo: Empresa | None = None,
    metadados: dict[str, Any] | None = None,
    request=None,
) -> PlatformAuditLog:
    ator = usuario if usuario is not None else getattr(request, 'user', None)
    if ator is not None and not getattr(ator, 'is_authenticated', False):
        ator = None
    return PlatformAuditLog.objects.create(
        usuario=ator,
        acao=acao,
        tenant_alvo=tenant_alvo,
        metadados=metadados or {},
        ip=extrair_ip(request),
    )


class IsPlatformAdmin(BasePermission):
    """Restringe o endpoint exclusivamente a usuários ``PLATFORM_ADMIN``."""

    message = 'Apenas administradores da plataforma (PLATFORM_ADMIN) têm acesso a este recurso.'

    def has_permission(self, request, view) -> bool:
        if not (request.user and request.user.is_authenticated):
            return False
        if obter_impersonation_da_requisicao(request) is not None:
            return False
        return eh_platform_admin(request.user)


class IsPlatformSupportOrAdmin(BasePermission):
    """Permite acesso a ``PLATFORM_ADMIN`` e ``PLATFORM_SUPPORT``, nunca a usuários de tenants."""

    message = 'Apenas a equipe da plataforma (Admin ou Suporte) tem acesso a este recurso.'

    def has_permission(self, request, view) -> bool:
        if not (request.user and request.user.is_authenticated):
            return False
        # Encerramento de impersonation precisa aceitar o próprio token temporário.
        if (
            obter_impersonation_da_requisicao(request) is not None
            and not getattr(view, 'permitir_em_impersonation', False)
        ):
            return False
        return eh_platform_staff(request.user)
