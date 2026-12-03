"""
Multi-tenant Funil Etapa 2 — etapa B (dados): vincula empresa_id.

Registros existentes → Matriz (legado pré-tenant). Novos gravam via TenantAware.
"""

from django.db import migrations

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    Empresa = apps.get_model('tenants', 'Empresa')
    matriz = obter_ou_criar_matriz(Empresa, banco)

    for model_name in (
        'RepescagemBioImportacao',
        'RepescagemBioRegistro',
        'RepescagemBioPedidoPap',
        'AssertivaNomeCache',
    ):
        Model = apps.get_model('crm_app', model_name)
        Model.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0284_tenant_funil_bio_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
