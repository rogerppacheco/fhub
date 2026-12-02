"""
Multi-tenant Esteira Etapa 2 — etapa B (dados): vincula ``empresa_id``.

- Anexo → empresa do ``PendenciaIndevidaRegistro``; sem registro → Matriz.
- GrupoDisparo → empresa de configs Esteira/Antecipar que o referenciam;
  órfãos → Matriz (``matriz-fhub``).
"""

from django.db import migrations
from django.db.models import OuterRef, Subquery

from tenants.matriz import obter_ou_criar_matriz


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    Empresa = apps.get_model('tenants', 'Empresa')
    matriz = obter_ou_criar_matriz(Empresa, banco)

    Anexo = apps.get_model('crm_app', 'PendenciaIndevidaAnexo')
    Registro = apps.get_model('crm_app', 'PendenciaIndevidaRegistro')
    empresa_do_registro = Subquery(
        Registro.objects.using(banco)
        .filter(pk=OuterRef('registro_id'))
        .values('empresa_id')[:1]
    )
    Anexo.objects.using(banco).filter(empresa__isnull=True, registro__isnull=False).update(
        empresa_id=empresa_do_registro
    )
    Anexo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    Grupo = apps.get_model('crm_app', 'GrupoDisparo')
    EsteiraConfig = apps.get_model('crm_app', 'EsteiraVendasConfig')
    AnteciparConfig = apps.get_model('crm_app', 'AnteciparInstalacaoConfig')

    # M2M through tables (nomes gerados pelo Django).
    through_esteira = EsteiraConfig.relatorio_pendencia_cliente_grupos.through
    through_antecipar = AnteciparConfig.grupos_destino.through

    for grupo in Grupo.objects.using(banco).filter(empresa__isnull=True).iterator():
        empresa_id = None
        link = (
            through_esteira.objects.using(banco)
            .filter(grupodisparo_id=grupo.pk)
            .first()
        )
        if link:
            cfg = EsteiraConfig.objects.using(banco).filter(pk=link.esteiravendasconfig_id).first()
            if cfg and cfg.empresa_id:
                empresa_id = cfg.empresa_id
        if not empresa_id:
            link = (
                through_antecipar.objects.using(banco)
                .filter(grupodisparo_id=grupo.pk)
                .first()
            )
            if link:
                cfg = AnteciparConfig.objects.using(banco).filter(
                    pk=link.anteciparinstalacaoconfig_id
                ).first()
                if cfg and cfg.empresa_id:
                    empresa_id = cfg.empresa_id
        if not empresa_id:
            # FK legado ``grupo`` em AnteciparInstalacaoConfig
            cfg = (
                AnteciparConfig.objects.using(banco)
                .filter(grupo_id=grupo.pk)
                .exclude(empresa_id__isnull=True)
                .first()
            )
            if cfg:
                empresa_id = cfg.empresa_id
        Grupo.objects.using(banco).filter(pk=grupo.pk).update(
            empresa_id=empresa_id or matriz.pk
        )


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0281_tenant_esteira_anexo_grupo_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
