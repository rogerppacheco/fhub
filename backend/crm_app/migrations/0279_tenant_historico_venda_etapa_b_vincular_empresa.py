"""
Multi-tenant, HistoricoAlteracaoVenda, etapa B (dados): vincula ``empresa_id``.

- Com venda → empresa da venda.
- Sem venda → Empresa Matriz Fhub (slug matriz-fhub).
"""

from django.db import migrations
from django.db.models import OuterRef, Subquery

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    Historico = apps.get_model('crm_app', 'HistoricoAlteracaoVenda')
    Venda = apps.get_model('crm_app', 'Venda')

    empresa_da_venda = Subquery(
        Venda.objects.using(banco)
        .filter(pk=OuterRef('venda_id'))
        .values('empresa_id')[:1]
    )
    Historico.objects.using(banco).filter(empresa__isnull=True, venda__isnull=False).update(
        empresa_id=empresa_da_venda
    )
    Historico.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0278_tenant_historico_venda_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
