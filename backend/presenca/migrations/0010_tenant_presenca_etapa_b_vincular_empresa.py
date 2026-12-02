"""Presença multi-tenant, etapa B: vincula registros existentes à Matriz."""

from django.db import migrations

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    for nome in (
        'MotivoAusencia',
        'Presenca',
        'ConfirmacaoPresencaDia',
        'DiaNaoUtil',
        'LogLembretePresencaSupervisor',
    ):
        Modelo = apps.get_model('presenca', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('presenca', '0009_tenant_presenca_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
