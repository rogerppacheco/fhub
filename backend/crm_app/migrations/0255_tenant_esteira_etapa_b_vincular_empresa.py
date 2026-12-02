"""
Multi-tenant, módulo Esteira, etapa B (dados): vincula ``empresa_id``.

- Com venda → empresa da venda.
- Sessão de lista → empresa do envio (ou da venda escolhida).
- Item Nio → empresa da venda (ou da execução).
- Débito Nio → empresa do lote.
- Configs/jobs/lotes sem venda → Empresa Matriz Fhub.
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

    for nome in ('VendaEsteiraEvento', 'PendenciaIndevidaRegistro', 'NioReagendamentoItem'):
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True, venda__isnull=False).update(
            empresa_id=empresa_da_venda
        )
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    ListaSessao = apps.get_model('crm_app', 'ListaAgendamentoVendedorSessao')
    empresa_venda_escolhida = Subquery(
        Venda.objects.using(banco)
        .filter(pk=OuterRef('venda_escolhida_id'))
        .values('empresa_id')[:1]
    )
    ListaSessao.objects.using(banco).filter(
        empresa__isnull=True, venda_escolhida__isnull=False
    ).update(empresa_id=empresa_venda_escolhida)

    for nome in (
        'ListaAgendamentoVendedorEnviado',
        'EsteiraVendasConfig',
        'SyncStatusEsteiraExecucao',
        'NioReagendamentoExecucao',
        'ChurnConsultaDebitoLote',
    ):
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    Enviado = apps.get_model('crm_app', 'ListaAgendamentoVendedorEnviado')
    empresa_do_envio = Subquery(
        Enviado.objects.using(banco)
        .filter(pk=OuterRef('envio_id'))
        .values('empresa_id')[:1]
    )
    ListaSessao.objects.using(banco).filter(empresa__isnull=True).update(empresa_id=empresa_do_envio)
    ListaSessao.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    Execucao = apps.get_model('crm_app', 'NioReagendamentoExecucao')
    empresa_da_execucao = Subquery(
        Execucao.objects.using(banco)
        .filter(pk=OuterRef('execucao_id'))
        .values('empresa_id')[:1]
    )
    Item = apps.get_model('crm_app', 'NioReagendamentoItem')
    Item.objects.using(banco).filter(empresa__isnull=True).update(empresa_id=empresa_da_execucao)
    Item.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    Lote = apps.get_model('crm_app', 'ChurnConsultaDebitoLote')
    empresa_do_lote = Subquery(
        Lote.objects.using(banco)
        .filter(pk=OuterRef('lote_id'))
        .values('empresa_id')[:1]
    )
    Debito = apps.get_model('crm_app', 'ChurnConsultaDebitoNio')
    Debito.objects.using(banco).filter(empresa__isnull=True, lote__isnull=False).update(
        empresa_id=empresa_do_lote
    )
    Debito.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0254_tenant_esteira_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
