"""Onda C: etapa B — vincula empresa via venda / boas-vindas / Matriz."""

from django.db import migrations
from django.db.models import OuterRef, Subquery

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    Venda = apps.get_model('crm_app', 'Venda')
    empresa_da_venda = Subquery(
        Venda.objects.using(banco).filter(pk=OuterRef('venda_id')).values('empresa_id')[:1]
    )

    Enviado = apps.get_model('crm_app', 'BoasVindasEnviado')
    Enviado.objects.using(banco).filter(empresa__isnull=True, venda__isnull=False).update(
        empresa_id=empresa_da_venda
    )
    Enviado.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    empresa_do_envio = Subquery(
        Enviado.objects.using(banco)
        .filter(pk=OuterRef('boas_vindas_enviado_id'))
        .values('empresa_id')[:1]
    )
    Msg = apps.get_model('crm_app', 'MensagemClienteBoasVindas')
    Msg.objects.using(banco).filter(empresa__isnull=True).update(empresa_id=empresa_do_envio)
    Msg.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    for nome in ('StatusBoasVindas', 'QualidadeFocoTratamento'):
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0263_tenant_onda_c_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
