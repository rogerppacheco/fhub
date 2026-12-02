"""
Multi-tenant, Esteira satélites, etapa B: vincula ``empresa_id`` via venda;
resto → Empresa Matriz Fhub.
"""

from django.db import migrations
from django.db.models import OuterRef, Subquery

from tenants.matriz import obter_ou_criar_matriz

MODELOS = (
    'PendenciaClienteMsgEnviada',
    'LembreteInstalacaoEnviado',
    'PossoAnteciparVendedorEnviado',
    'PossoReagendarConsultorSessao',
    'ReagendamentoClienteSessao',
)


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    Venda = apps.get_model('crm_app', 'Venda')
    empresa_da_venda = Subquery(
        Venda.objects.using(banco)
        .filter(pk=OuterRef('venda_id'))
        .values('empresa_id')[:1]
    )

    for nome in MODELOS:
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True, venda__isnull=False).update(
            empresa_id=empresa_da_venda
        )
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


def reverter(apps, schema_editor):
    banco = schema_editor.connection.alias
    for nome in MODELOS:
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).update(empresa=None)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0269_tenant_esteira_satelites_etapa_a_empresa_opcional'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(vincular, reverter),
    ]
