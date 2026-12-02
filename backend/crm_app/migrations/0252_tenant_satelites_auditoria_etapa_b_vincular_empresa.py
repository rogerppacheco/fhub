"""
Multi-tenant, satélites da Auditoria, etapa B (dados): vincula ``empresa_id``.

- SessaoTratamento / PedidoAjudaGc / AnteciparInstalacaoSolicitacao com venda
  → empresa da venda; demais → Empresa Matriz Fhub.
- Configs singleton e EtapaErroAjudaGc → Matriz (outros tenants criam sob demanda).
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

    for nome in ('SessaoTratamento', 'PedidoAjudaGc', 'AnteciparInstalacaoSolicitacao'):
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True, venda__isnull=False).update(
            empresa_id=empresa_da_venda
        )
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    for nome in (
        'AnteciparInstalacaoConfig',
        'RelatorioTratamentoConfig',
        'EtapaErroAjudaGc',
    ):
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0251_tenant_satelites_auditoria_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
