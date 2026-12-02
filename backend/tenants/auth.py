"""
Identificação do usuário fora do DRF.

Os middlewares de tenant e de cobrança rodam antes das views, quando o DRF ainda
não autenticou ninguém. ``identificar_usuario`` repete, na mesma ordem, a
autenticação padrão da API (JWT e depois sessão) para que eles possam decidir
com base em quem está chamando.
"""
from django.contrib.auth import get_user
from rest_framework_simplejwt.authentication import JWTAuthentication

_ATRIBUTO_CACHE = '_tenants_usuario_identificado'


def identificar_usuario(request):
    """
    Retorna o usuário autenticado da requisição, ou ``None``.

    Nunca levanta exceção nem rejeita a requisição: credencial ausente ou inválida
    resulta em ``None``, e a recusa (401) continua sendo responsabilidade da view.
    O resultado fica em cache na própria requisição.
    """
    if hasattr(request, _ATRIBUTO_CACHE):
        return getattr(request, _ATRIBUTO_CACHE)

    usuario = _usuario_do_jwt(request)
    if usuario is None:
        usuario = _usuario_da_sessao(request)

    setattr(request, _ATRIBUTO_CACHE, usuario)
    return usuario


def _usuario_do_jwt(request):
    try:
        autenticado = JWTAuthentication().authenticate(request)
    except Exception:
        # Token inválido, expirado ou de usuário inativo: tratado como anônimo.
        return None
    return autenticado[0] if autenticado else None


def _usuario_da_sessao(request):
    if not hasattr(request, 'session'):
        return None
    try:
        usuario = get_user(request)
    except Exception:
        return None
    return usuario if usuario.is_authenticated else None
