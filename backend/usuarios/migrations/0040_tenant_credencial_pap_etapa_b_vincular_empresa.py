"""Governança: CredencialRoboPAP etapa B — vincula à Matriz."""

from django.db import migrations

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    Credencial = apps.get_model('usuarios', 'CredencialRoboPAP')
    Credencial.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('usuarios', '0039_tenant_credencial_pap_etapa_a_empresa_opcional'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
