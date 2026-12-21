"""
Contexto do tenant (empresa) corrente.

O contexto fica em um ``threading.local``: cada thread do Gunicorn enxerga apenas
o que ela mesma definiu. O ``TenantMiddleware`` define o contexto na entrada da
requisição e o limpa na saída. São três situações:

- **Empresa definida** (``set_current_tenant`` / ``tenant_context``): leituras e
  gravações ficam restritas a ela.
- **Escopo global** (``ativar_escopo_global`` / ``escopo_global``): leitura de todas
  as empresas. É explícito e só a Diretoria Fhub o recebe, pelo middleware.
- **Nada definido** — webhooks, links públicos, Celery, agendador, comandos, shell
  e threads abertas por uma requisição: com ``TENANT_SEM_CONTEXTO_USA_MATRIZ``
  ligado, leituras e gravações caem na Empresa Matriz (``tenants.models``).

Uma rotina que roda fora de requisição e atende outra empresa deve usar
``tenant_context(empresa)``; a que precisa de todas, ``escopo_global()``.
"""
import threading
from contextlib import contextmanager

from .matriz import MATRIZ_SLUG

_thread_locals = threading.local()


class TenantNaoDefinido(RuntimeError):
    """Um registro de tenant foi salvo sem empresa e sem tenant no contexto."""


def set_current_tenant(tenant):
    """Define a empresa corrente desta thread (``None`` equivale a limpar)."""
    _thread_locals.tenant = tenant


def get_current_tenant():
    """Retorna a empresa corrente desta thread, ou ``None`` se não houver."""
    return getattr(_thread_locals, 'tenant', None)


def clear_current_tenant():
    """Remove a empresa corrente desta thread (não mexe no escopo global)."""
    if hasattr(_thread_locals, 'tenant'):
        del _thread_locals.tenant


def ativar_escopo_global():
    """Libera a leitura de todas as empresas nesta thread, enquanto não houver empresa definida."""
    _thread_locals.escopo_global = True


def desativar_escopo_global():
    """Encerra o escopo global desta thread."""
    if hasattr(_thread_locals, 'escopo_global'):
        del _thread_locals.escopo_global


def em_escopo_global():
    """Indica se esta thread lê todas as empresas: escopo global ativo e nenhuma empresa definida."""
    return get_current_tenant() is None and getattr(_thread_locals, 'escopo_global', False)


def limpar_contexto():
    """Remove a empresa corrente e o escopo global desta thread."""
    clear_current_tenant()
    desativar_escopo_global()


def opera_na_matriz():
    """
    Indica se esta thread opera sobre os dados da Empresa Matriz: a empresa do
    contexto é a Matriz ou não há empresa definida (as gravações caem nela).

    Os módulos herdados ainda não migrados guardam dados sem ``empresa_id`` — na
    prática, dados da Matriz. Um efeito colateral que grava neles só pode
    acontecer quando isto é verdadeiro.
    """
    tenant = get_current_tenant()
    return tenant is None or tenant.slug == MATRIZ_SLUG


def eh_usuario_global(usuario):
    """
    Usuário autenticado da plataforma (Control Plane): ``PLATFORM_ADMIN``,
    ``PLATFORM_SUPPORT``, superusuário ou sem empresa vinculada.

    Usuários globais operam em qualquer empresa (quando autorizados) e não passam
    pelo paywall de cobrança do tenant.
    """
    if usuario is None or not getattr(usuario, 'is_authenticated', False):
        return False
    role = getattr(usuario, 'platform_role', None)
    if role in ('PLATFORM_ADMIN', 'PLATFORM_SUPPORT'):
        return True
    return bool(usuario.is_superuser or getattr(usuario, 'empresa_id', None) is None)


def restringir_ao_tenant(queryset, campo='empresa'):
    """
    Restringe ``queryset`` às linhas da empresa do contexto; sem contexto, não filtra.

    Para models que têm ``empresa`` mas não usam o ``TenantManager`` — caso de
    ``Usuario``, cujo manager precisa enxergar todos os usuários para autenticar.
    """
    tenant = get_current_tenant()
    if tenant is None:
        return queryset
    return queryset.filter(**{f'{campo}_id': tenant.pk})


def _restaurar(tenant, escopo_global_ativo):
    if tenant is None:
        clear_current_tenant()
    else:
        set_current_tenant(tenant)
    if escopo_global_ativo:
        ativar_escopo_global()
    else:
        desativar_escopo_global()


@contextmanager
def tenant_context(tenant):
    """Executa um bloco com ``tenant`` como empresa corrente e restaura o valor anterior."""
    anterior = get_current_tenant()
    set_current_tenant(tenant)
    try:
        yield tenant
    finally:
        if anterior is None:
            clear_current_tenant()
        else:
            set_current_tenant(anterior)


def empresas_ativas_para_job(*, empresa_id=None, empresa_slug=None):
    """
    Empresas a processar em job/comando fora de uma requisição com tenant.

    - Com ``empresa_id`` ou ``empresa_slug``, só aquela (se ativa).
    - Com tenant já no contexto, só a corrente.
    - Sem contexto, todas as empresas ativas — o chamador deve usar
      ``tenant_context(empresa)`` em cada uma (nunca gravar “às cegas” na Matriz).
    """
    from tenants.models import Empresa

    if empresa_id is not None:
        return list(Empresa.objects.filter(pk=empresa_id, ativo=True))
    if empresa_slug:
        return list(Empresa.objects.filter(slug=empresa_slug, ativo=True))
    tenant = get_current_tenant()
    if tenant is not None:
        return [tenant]
    return list(Empresa.objects.filter(ativo=True).order_by('id'))


@contextmanager
def escopo_global():
    """Executa um bloco lendo todas as empresas e restaura o contexto anterior."""
    tenant_anterior = get_current_tenant()
    escopo_anterior = getattr(_thread_locals, 'escopo_global', False)
    clear_current_tenant()
    ativar_escopo_global()
    try:
        yield
    finally:
        _restaurar(tenant_anterior, escopo_anterior)
