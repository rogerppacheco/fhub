"""
Multi-tenant, catálogos de vendas, etapa B (dados): vincula à Empresa Matriz Fhub
todos os registros de Operadora, Plano, FormaPagamento, StatusCRM,
MotivoPendencia e StatusAgendamento que ainda não têm empresa. A Matriz é criada
se não existir.
"""

from django.db import migrations

from tenants.matriz import obter_ou_criar_matriz

MODELOS = (
    'Operadora',
    'Plano',
    'FormaPagamento',
    'StatusCRM',
    'MotivoPendencia',
    'StatusAgendamento',
)


def vincular_a_matriz(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    for nome in MODELOS:
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0242_tenant_catalogos_etapa_a_empresa_opcional'),
    ]

    operations = [
        # Na volta não há o que desfazer: a etapa A remove a coluna.
        migrations.RunPython(vincular_a_matriz, migrations.RunPython.noop),
    ]
