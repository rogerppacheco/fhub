"""
Multi-tenant, módulo Funil, etapa B (dados): vincula ``empresa_id``.

- Eventos WPP → empresa da tentativa.
- Contatos/envios mailing → empresa do lote / contato.
- Demais (histórico PAP, templates, configs, lotes) → Empresa Matriz Fhub.
"""

from django.db import migrations
from django.db.models import OuterRef, Subquery

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)

    for nome in (
        'FunilVendaWppTentativa',
        'HistoricoPapPedido',
        'HistoricoPapBusca',
        'FunilTemplateEnvio',
        'MailingLote',
        'FunilTratamento',
        'ConfigDisparoFunil',
        'FunilDisparoLote',
    ):
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    Tentativa = apps.get_model('crm_app', 'FunilVendaWppTentativa')
    empresa_da_tentativa = Subquery(
        Tentativa.objects.using(banco)
        .filter(pk=OuterRef('tentativa_id'))
        .values('empresa_id')[:1]
    )
    Evento = apps.get_model('crm_app', 'FunilVendaWppEvento')
    Evento.objects.using(banco).filter(empresa__isnull=True).update(empresa_id=empresa_da_tentativa)
    Evento.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    Lote = apps.get_model('crm_app', 'MailingLote')
    empresa_do_lote = Subquery(
        Lote.objects.using(banco)
        .filter(pk=OuterRef('lote_id'))
        .values('empresa_id')[:1]
    )
    Contato = apps.get_model('crm_app', 'MailingContato')
    Contato.objects.using(banco).filter(empresa__isnull=True).update(empresa_id=empresa_do_lote)
    Contato.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    empresa_do_contato = Subquery(
        Contato.objects.using(banco)
        .filter(pk=OuterRef('contato_id'))
        .values('empresa_id')[:1]
    )
    Envio = apps.get_model('crm_app', 'MailingEnvio')
    Envio.objects.using(banco).filter(empresa__isnull=True).update(empresa_id=empresa_do_contato)
    Envio.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0257_tenant_funil_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
