"""
Sessão do frontend: quem está autenticado e em quais empresas pode operar.

O login é global, anterior à escolha da empresa (``/api/auth/`` é rota pública no
``TenantMiddleware``). Depois dele, o frontend precisa saber para onde levar o
usuário: a Diretoria Fhub escolhe entre todas as empresas ativas; o usuário de
uma empresa só tem a dele.
"""
from typing import Any

from django.db.models import QuerySet

from billing.models import Assinatura
from usuarios.permissions import administra_a_empresa

from .models import Empresa
from .utils import eh_usuario_global


def empresas_acessiveis(usuario: Any) -> QuerySet[Empresa]:
    """
    Empresas ativas em que ``usuario`` pode operar, com a assinatura já carregada.

    Empresa inativa não entra nem para a Diretoria: o ``TenantMiddleware`` responde
    404 para o slug dela, então oferecê-la na tela só levaria a um erro.
    """
    empresas = Empresa.objects.filter(ativo=True).select_related('assinatura')
    if eh_usuario_global(usuario):
        return empresas
    return empresas.filter(pk=usuario.empresa_id)


def _resumo_da_empresa(empresa: Empresa, usuario_global: bool) -> dict[str, Any]:
    # Empresa sem assinatura não tem o atributo reverso: tratada como bloqueada.
    assinatura = getattr(empresa, 'assinatura', None)
    status = assinatura.status if assinatura is not None else None
    return {
        'slug': empresa.slug,
        'nome': empresa.nome,
        'assinatura_status': status,
        # Mesma regra do paywall (BillingMiddleware): a Diretoria nunca é bloqueada.
        'acesso_liberado': usuario_global or not Assinatura.status_bloqueia(status),
    }


def montar_sessao(usuario: Any) -> dict[str, Any]:
    """Dados do usuário autenticado e das empresas dele, para o frontend."""
    usuario_global = eh_usuario_global(usuario)
    return {
        'usuario': {
            'id': usuario.pk,
            'username': usuario.username,
            'nome': usuario.get_full_name() or usuario.username,
            'email': usuario.email,
            'perfil': usuario.perfil.nome if usuario.perfil_id else None,
            'global': usuario_global,
            # O frontend usa para mostrar ou esconder o que é de quem administra a
            # empresa (cadastros, usuários). Quem autoriza de fato é cada rota.
            'administra_empresa': administra_a_empresa(usuario),
            'obriga_troca_senha': usuario.obriga_troca_senha,
        },
        'empresas': [
            _resumo_da_empresa(empresa, usuario_global)
            for empresa in empresas_acessiveis(usuario)
        ],
    }
