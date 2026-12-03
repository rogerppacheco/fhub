"""
Importações D2 — etapa B (dados): vincula registros existentes à Matriz.
"""

from django.db import migrations

from tenants.matriz import obter_ou_criar_matriz


MODELOS = (
    'CicloPagamento',
    'AreaVenda',
    'LogImportacaoOSAB',
    'LogImportacaoLegado',
    'LogImportacaoAgendamento',
    'LogImportacaoChurn',
    'LogImportacaoDFV',
    'LogImportacaoGdpPreco',
    'GdpPrecoMunicipio',
    'LogImportacaoRecompra',
    'LogImportacaoEstabelecimentoCNPJ',
)


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    Empresa = apps.get_model('tenants', 'Empresa')
    matriz = obter_ou_criar_matriz(Empresa, banco)

    for nome in MODELOS:
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0293_tenant_importacoes_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
