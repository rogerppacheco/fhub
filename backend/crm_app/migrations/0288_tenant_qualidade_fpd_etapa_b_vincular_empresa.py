"""
Multi-tenant Qualidade/FPD Etapa 2 — etapa B (dados):

``HistoricoBuscaFatura`` / ``LogImportacaoFPD`` sem empresa → Matriz
(``matriz-fhub``). ``Usuario.empresa`` não está no state histórico estável
em todos os bancos de teste; backfill uniforme evita FieldError.
"""

from django.db import migrations

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    Empresa = apps.get_model('tenants', 'Empresa')
    matriz = obter_ou_criar_matriz(Empresa, banco)

    for nome in ('HistoricoBuscaFatura', 'LogImportacaoFPD'):
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0287_tenant_qualidade_fpd_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
