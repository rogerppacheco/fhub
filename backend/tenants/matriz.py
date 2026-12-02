"""
Empresa Matriz Fhub: a empresa dona dos dados anteriores ao multi-tenant.

As migrações de dados que convertem um model herdado para ``TenantAwareModel``
vinculam os registros existentes a ela. Enquanto houver caminhos herdados que
gravam sem empresa no contexto (webhooks, tarefas Celery, comandos), eles também
gravam na Matriz — ver ``TENANT_SEM_CONTEXTO_USA_MATRIZ`` em ``tenants.models``.

A Matriz existe para testes e para abrigar o legado: criada por migração, fica
sem gestor e sem assinatura (sem onboarding). Quem precisar de assinatura ativa
num teste cria a assinatura no próprio teste (ver ``tenants.testing``).
"""
from django.apps import apps

MATRIZ_SLUG = 'matriz-fhub'
MATRIZ_NOME = 'Empresa Matriz Fhub'


def obter_ou_criar_matriz(Empresa, banco=None):
    """
    Retorna a Empresa Matriz, criando-a se não existir.

    Recebe a classe do model para funcionar em migrações, com o model histórico
    (``apps.get_model('tenants', 'Empresa')``). Criada por esse caminho, a Matriz
    não passa pelo onboarding: não ganha gestor automático nem assinatura.
    """
    matriz, _ = Empresa.objects.using(banco).get_or_create(
        slug=MATRIZ_SLUG, defaults={'nome': MATRIZ_NOME}
    )
    return matriz


def buscar_matriz():
    """Retorna a Empresa Matriz, ou ``None`` se ainda não foi criada. Não cria."""
    Empresa = apps.get_model('tenants', 'Empresa')
    return Empresa.objects.filter(slug=MATRIZ_SLUG).first()
