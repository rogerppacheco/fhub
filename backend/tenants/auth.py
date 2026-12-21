"""
Identificação do usuário e do token JWT fora do DRF.

Os middlewares de tenant e de cobrança rodam antes das views, quando o DRF ainda
não autenticou ninguém. ``identificar_usuario`` repete, na mesma ordem, a
autenticação padrão da API (JWT e depois sessão) para que eles possam decidir
com base em quem está chamando.
"""
from django.contrib.auth import get_user
from rest_framework_simplejwt.authentication import JWTAuthentication

_ATRIBUTO_CACHE = '_tenants_usuario_identificado'
_ATRIBUTO_TOKEN_CACHE = '_tenants_token_identificado'


def _autenticar_jwt(request):
    if hasattr(request, _ATRIBUTO_TOKEN_CACHE):
        return getattr(request, _ATRIBUTO_CACHE, None), getattr(request, _ATRIBUTO_TOKEN_CACHE)
    try:
        autenticado = JWTAuthentication().authenticate(request)
    except Exception:
        setattr(request, _ATRIBUTO_TOKEN_CACHE, None)
        return None, None
    if not autenticado:
        setattr(request, _ATRIBUTO_TOKEN_CACHE, None)
        return None, None
    usuario, token = autenticado
    setattr(request, _ATRIBUTO_TOKEN_CACHE, token)
    return usuario, token


def identificar_token(request):
    """Retorna o token SimpleJWT validado da requisição, ou ``None``."""
    if hasattr(request, _ATRIBUTO_TOKEN_CACHE):
        return getattr(request, _ATRIBUTO_TOKEN_CACHE)
    _, token = _autenticar_jwt(request)
    return token


def identificar_usuario(request):
    """
    Retorna o usuário autenticado da requisição, ou ``None``.

    Nunca levanta exceção nem rejeita a requisição: credencial ausente ou inválida
    resulta em ``None``, e a recusa (401) continua sendo responsabilidade da view.
    O resultado fica em cache na própria requisição.
    """
    if hasattr(request, _ATRIBUTO_CACHE):
        return getattr(request, _ATRIBUTO_CACHE)

    usuario, _ = _autenticar_jwt(request)
    if usuario is None:
        usuario = _usuario_da_sessao(request)

    setattr(request, _ATRIBUTO_CACHE, usuario)
    return usuario


def _usuario_da_sessao(request):
    if not hasattr(request, 'session'):
        return None
    try:
        usuario = get_user(request)
    except Exception:
        return None
    return usuario if usuario.is_authenticated else None
