"""Multi-tenant, PagamentoComissao*, etapa B: vincula empresa (item via pagamento; resto Matriz)."""

from django.db import migrations
from django.db.models import OuterRef, Subquery

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    PagamentoComissao = apps.get_model('crm_app', 'PagamentoComissao')
    PagamentoComissaoItem = apps.get_model('crm_app', 'PagamentoComissaoItem')

    PagamentoComissao.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    empresa_do_pagamento = Subquery(
        PagamentoComissao.objects.using(banco)
        .filter(pk=OuterRef('pagamento_id'))
        .values('empresa_id')[:1]
    )
    PagamentoComissaoItem.objects.using(banco).filter(empresa__isnull=True).update(
        empresa_id=empresa_do_pagamento
    )
    PagamentoComissaoItem.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


def reverter(apps, schema_editor):
    banco = schema_editor.connection.alias
    for nome in ('PagamentoComissao', 'PagamentoComissaoItem'):
        apps.get_model('crm_app', nome).objects.using(banco).update(empresa=None)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0272_tenant_pagamento_comissao_etapa_a_empresa_opcional'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(vincular, reverter),
    ]
