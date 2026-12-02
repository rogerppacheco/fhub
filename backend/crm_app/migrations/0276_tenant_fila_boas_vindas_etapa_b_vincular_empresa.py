"""Multi-tenant, FilaEnvioBoasVindas, etapa B: vincula via venda; resto Matriz."""

from django.db import migrations
from django.db.models import OuterRef, Subquery

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    Venda = apps.get_model('crm_app', 'Venda')
    Modelo = apps.get_model('crm_app', 'FilaEnvioBoasVindas')
    empresa_da_venda = Subquery(
        Venda.objects.using(banco)
        .filter(pk=OuterRef('venda_id'))
        .values('empresa_id')[:1]
    )
    Modelo.objects.using(banco).filter(empresa__isnull=True, venda__isnull=False).update(
        empresa_id=empresa_da_venda
    )
    Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


def reverter(apps, schema_editor):
    banco = schema_editor.connection.alias
    apps.get_model('crm_app', 'FilaEnvioBoasVindas').objects.using(banco).update(empresa=None)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0275_tenant_fila_boas_vindas_etapa_a_empresa_opcional'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(vincular, reverter),
    ]
