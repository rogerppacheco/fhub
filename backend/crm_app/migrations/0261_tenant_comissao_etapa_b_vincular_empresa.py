"""Multi-tenant, módulo Comissão, etapa B: vincula empresa via plano/faixa/config ou Matriz."""

from django.db import migrations
from django.db.models import OuterRef, Subquery

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    Plano = apps.get_model('crm_app', 'Plano')
    empresa_do_plano = Subquery(
        Plano.objects.using(banco).filter(pk=OuterRef('plano_id')).values('empresa_id')[:1]
    )

    for nome in ('PlanoValoresComissao', 'ComissaoOperadora', 'RegraComissao', 'RegraComissaoFaixaPlano'):
        Modelo = apps.get_model('crm_app', nome)
        if any(f.name == 'plano' for f in Modelo._meta.fields):
            Modelo.objects.using(banco).filter(empresa__isnull=True, plano__isnull=False).update(
                empresa_id=empresa_do_plano
            )
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    for nome in ('RegraComissaoFaixa', 'ConfigComissaoVendedor', 'ConfigIsencaoBoletoVolume'):
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    Faixa = apps.get_model('crm_app', 'RegraComissaoFaixa')
    empresa_da_faixa = Subquery(
        Faixa.objects.using(banco).filter(pk=OuterRef('faixa_id')).values('empresa_id')[:1]
    )
    FaixaPlano = apps.get_model('crm_app', 'RegraComissaoFaixaPlano')
    FaixaPlano.objects.using(banco).filter(empresa__isnull=True).update(empresa_id=empresa_da_faixa)
    FaixaPlano.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    Config = apps.get_model('crm_app', 'ConfigComissaoVendedor')
    empresa_da_config = Subquery(
        Config.objects.using(banco).filter(pk=OuterRef('config_id')).values('empresa_id')[:1]
    )
    Pvc = apps.get_model('crm_app', 'PlanoValoresComissaoVendedor')
    Pvc.objects.using(banco).filter(empresa__isnull=True).update(empresa_id=empresa_da_config)
    Pvc.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0260_tenant_comissao_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
