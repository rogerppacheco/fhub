"""
Multi-tenant, módulo Auditoria, etapa B (dados): vincula ``empresa_id``.

- AuditoriaLigacao / AuditoriaSemSlotGC com venda → empresa da venda.
- DemandaInclusaoViabilidade e registros sem venda → Empresa Matriz Fhub.
"""

from django.db import migrations
from django.db.models import OuterRef, Subquery

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    Venda = apps.get_model('crm_app', 'Venda')

    empresa_da_venda = Subquery(
        Venda.objects.using(banco)
        .filter(pk=OuterRef('venda_id'))
        .values('empresa_id')[:1]
    )

    for nome in ('AuditoriaLigacao', 'AuditoriaSemSlotGC'):
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True, venda__isnull=False).update(
            empresa_id=empresa_da_venda
        )
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    Demanda = apps.get_model('crm_app', 'DemandaInclusaoViabilidade')
    Demanda.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0248_tenant_auditoria_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
