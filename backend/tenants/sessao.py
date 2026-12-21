"""
Sessão do frontend: quem está autenticado, papel no Control Plane, eventual modo
de Impersonation e em quais empresas pode operar.

O login é global, anterior à escolha da empresa (``/api/auth/`` é rota pública no
``TenantMiddleware``). Depois dele, o frontend precisa saber para onde levar o
usuário: equipe da plataforma acessa ``/platform`` ou escolhe empresas; usuário de
uma empresa só tem a dele.
"""
from datetime import datetime, timezone as dt_timezone
from typing import Any

from django.db.models import QuerySet

from billing.models import Assinatura
from usuarios.permissions import administra_a_empresa

from .models import Empresa
from .platform_permissions import (
    obter_impersonation_da_requisicao,
    obter_papel_plataforma,
)
from .utils import eh_usuario_global


def empresas_acessiveis(usuario: Any, impersonation: dict[str, Any] | None = None) -> QuerySet[Empresa]:
    """
    Empresas ativas em que ``usuario`` pode operar, com a assinatura já carregada.

    Em modo Impersonation, restringe exclusivamente à empresa alvo da sessão
    assistida (mesmo que esteja suspensa ou em atraso, para permitir suporte).
    """
    if impersonation is not None:
        return Empresa.objects.filter(pk=impersonation.get('empresa_id')).select_related(
            'assinatura', 'assinatura__plano'
        )
    empresas = Empresa.objects.filter(ativo=True).select_related('assinatura', 'assinatura__plano')
    if eh_usuario_global(usuario):
        return empresas
    return empresas.filter(pk=usuario.empresa_id)


def _resumo_da_empresa(empresa: Empresa, usuario_global: bool) -> dict[str, Any]:
    # Empresa sem assinatura não tem o atributo reverso: tratada como bloqueada.
    assinatura = getattr(empresa, 'assinatura', None)
    status = assinatura.status if assinatura is not None else None
    bloqueada = assinatura is None or assinatura.bloqueia_acesso()
    plano = getattr(assinatura, 'plano', None) if assinatura is not None else None
    features = dict(getattr(plano, 'features', None) or {}) if plano is not None else {}
    return {
        'slug': empresa.slug,
        'nome': empresa.nome,
        'assinatura_status': status,
        # Mesma regra do paywall (BillingMiddleware): equipe da plataforma nunca é bloqueada.
        'acesso_liberado': usuario_global or not bloqueada,
        'features': features,
    }


def _serializar_impersonation(impersonation: dict[str, Any] | None) -> dict[str, Any] | None:
    if not impersonation:
        return None
    exp_ts = impersonation.get('exp')
    expira_em = (
        datetime.fromtimestamp(exp_ts, tz=dt_timezone.utc).isoformat()
        if isinstance(exp_ts, (int, float))
        else None
    )
    return {
        'ativo': True,
        'impersonation_id': impersonation.get('impersonation_id'),
        'empresa_id': impersonation.get('empresa_id'),
        'empresa_slug': impersonation.get('empresa_slug'),
        'empresa_nome': impersonation.get('empresa_nome'),
        'iniciado_por': impersonation.get('impersonated_by_username'),
        'papel': impersonation.get('impersonated_role'),
        'expira_em': expira_em,
    }


def _capacidades_crm(usuario: Any, usuario_global: bool) -> dict[str, bool]:
    """Flags de visualização na UI do tenant (a autorização real continua na API)."""
    from crm_app.perfis_acesso import GRUPOS_VISUALIZACAO_GESTAO, pode_ver_funil_vendas
    from crm_app.utils import is_member

    eh_super = bool(usuario_global or getattr(usuario, 'is_superuser', False))
    pode_equipe = eh_super or is_member(
        usuario,
        [*GRUPOS_VISUALIZACAO_GESTAO, 'Supervisor'],
    )
    pode_financeiro = eh_super or is_member(usuario, ['Diretoria', 'Admin'])
    pode_funil = eh_super or pode_ver_funil_vendas(usuario)
    return {
        'pode_ver_equipe': pode_equipe,
        'pode_ver_financeiro': pode_financeiro,
        'pode_ver_funil': pode_funil,
    }


def montar_sessao(usuario: Any, request=None) -> dict[str, Any]:
    """Dados do usuário autenticado e das empresas dele, para o frontend."""
    usuario_global = eh_usuario_global(usuario)
    platform_role = obter_papel_plataforma(usuario)
    impersonation = obter_impersonation_da_requisicao(request) if request is not None else None
    capacidades = _capacidades_crm(usuario, usuario_global or impersonation is not None)
    return {
        'usuario': {
            'id': usuario.pk,
            'username': usuario.username,
            'nome': usuario.get_full_name() or usuario.username,
            'email': usuario.email,
            'perfil': usuario.perfil.nome if usuario.perfil_id else None,
            'global': usuario_global,
            'platform_role': platform_role,
            # O frontend usa para mostrar ou esconder o que é de quem administra a
            # empresa (cadastros, usuários). Quem autoriza de fato é cada rota.
            'administra_empresa': administra_a_empresa(usuario),
            'pode_ver_equipe': capacidades['pode_ver_equipe'],
            'pode_ver_financeiro': capacidades['pode_ver_financeiro'],
            'pode_ver_funil': capacidades['pode_ver_funil'],
            'obriga_troca_senha': usuario.obriga_troca_senha,
        },
        'impersonation': _serializar_impersonation(impersonation),
        'empresas': [
            _resumo_da_empresa(empresa, usuario_global or impersonation is not None)
            for empresa in empresas_acessiveis(usuario, impersonation=impersonation)
        ],
    }
