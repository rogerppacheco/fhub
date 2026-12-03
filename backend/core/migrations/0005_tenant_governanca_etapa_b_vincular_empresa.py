"""
Governança D1 (core) — etapa B: vincula Matriz e copia calendário fiscal.
"""

from django.db import migrations

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    Empresa = apps.get_model('tenants', 'Empresa')
    DiaFiscal = apps.get_model('core', 'DiaFiscal')
    RegraAutomacao = apps.get_model('core', 'RegraAutomacao')
    matriz = obter_ou_criar_matriz(Empresa, banco)

    DiaFiscal.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)
    RegraAutomacao.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    dias_matriz = list(DiaFiscal.objects.using(banco).filter(empresa=matriz))
    for emp in Empresa.objects.using(banco).exclude(pk=matriz.pk):
        existentes = set(
            DiaFiscal.objects.using(banco)
            .filter(empresa=emp)
            .values_list('data', flat=True)
        )
        novos = [
            DiaFiscal(
                empresa=emp,
                data=d.data,
                peso_venda=d.peso_venda,
                peso_instalacao=d.peso_instalacao,
                feriado=d.feriado,
                observacao=d.observacao,
            )
            for d in dias_matriz
            if d.data not in existentes
        ]
        if novos:
            DiaFiscal.objects.using(banco).bulk_create(novos, batch_size=500)


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0004_tenant_governanca_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
