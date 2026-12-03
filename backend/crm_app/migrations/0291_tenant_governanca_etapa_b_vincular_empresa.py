"""
Governança D1 — etapa B (dados): vincula à Matriz e propaga config IA.
"""

from django.db import migrations

from tenants.matriz import obter_ou_criar_matriz

MODELOS = (
    'CidadeOfertaEspecial',
    'Campanha',
    'LancamentoFinanceiro',
    'PapBoEmUso',
    'HistoricoConsultaAutomacaoPAP',
    'WhatsAppIaConfig',
    'WhatsAppTelefoneSemIa',
)


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    Empresa = apps.get_model('tenants', 'Empresa')
    matriz = obter_ou_criar_matriz(Empresa, banco)

    for nome in MODELOS:
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    WhatsAppIaConfig = apps.get_model('crm_app', 'WhatsAppIaConfig')
    base = WhatsAppIaConfig.objects.using(banco).filter(empresa=matriz).first()
    if base:
        for emp in Empresa.objects.using(banco).exclude(pk=matriz.pk):
            if not WhatsAppIaConfig.objects.using(banco).filter(empresa=emp).exists():
                WhatsAppIaConfig.objects.using(banco).create(
                    empresa=emp,
                    ia_contatos_externos_ativa=base.ia_contatos_externos_ativa,
                    ia_clientes_venda_ativa=base.ia_clientes_venda_ativa,
                    ia_vendedores_duvidas_ativa=base.ia_vendedores_duvidas_ativa,
                    ia_boas_vindas_sugestao_ativa=base.ia_boas_vindas_sugestao_ativa,
                )


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0290_tenant_governanca_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
