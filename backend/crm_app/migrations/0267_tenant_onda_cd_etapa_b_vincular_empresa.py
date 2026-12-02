"""Onda C leftover + Onda D: etapa B — vincula empresa (venda/contrato/matriz)."""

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

    Contrato = apps.get_model('crm_app', 'ContratoM10')
    Contrato.objects.using(banco).filter(empresa__isnull=True, venda__isnull=False).update(
        empresa_id=empresa_da_venda
    )
    Contrato.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    empresa_do_contrato = Subquery(
        Contrato.objects.using(banco).filter(pk=OuterRef('contrato_id')).values('empresa_id')[:1]
    )
    Fatura = apps.get_model('crm_app', 'FaturaM10')
    Fatura.objects.using(banco).filter(empresa__isnull=True).update(empresa_id=empresa_do_contrato)
    Fatura.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    Cdoi = apps.get_model('crm_app', 'CdoiSolicitacao')
    Cdoi.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)
    empresa_cdoi = Subquery(
        Cdoi.objects.using(banco).filter(pk=OuterRef('solicitacao_id')).values('empresa_id')[:1]
    )
    Bloco = apps.get_model('crm_app', 'CdoiBloco')
    Bloco.objects.using(banco).filter(empresa__isnull=True).update(empresa_id=empresa_cdoi)
    Bloco.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    for nome in (
        'ControleTTDiaTratado',
        'ControleTTCreditoUsoDiario',
        'ControleTTCreditoCursorPap',
        'AgendamentoDisparo',
        'LogEnvioPerformance',
        'SafraM10',
        'ImportacaoOsab',
        'ImportacaoAgendamento',
        'ImportacaoRecompra',
        'ImportacaoFPD',
        'ImportacaoChurn',
        'ImportacaoEstabelecimentoCNPJ',
        'FhubApoia',
        'Comunicado',
        'DocumentoConhecimentoIA',
        'UrlConhecimentoIA',
    ):
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0266_tenant_onda_cd_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
