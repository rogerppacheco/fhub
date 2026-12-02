"""
Multi-tenant, satélites da Auditoria, etapa C (enforcement): ``empresa_id``
obrigatória; configs e etapas de erro passam a ser únicos por empresa.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'anteciparinstalacaoconfig',
    'etapaerroajudagc',
    'pedidoajudagc',
    'anteciparinstalacaosolicitacao',
    'sessaotratamento',
    'relatoriotratamentoconfig',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0252_tenant_satelites_auditoria_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        *(
            migrations.AlterField(
                model_name=modelo,
                name='empresa',
                field=models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    to='tenants.empresa',
                    verbose_name='Empresa',
                ),
            )
            for modelo in MODELOS
        ),
        migrations.AlterUniqueTogether(
            name='etapaerroajudagc',
            unique_together=set(),
        ),
        migrations.AddConstraint(
            model_name='etapaerroajudagc',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'contexto', 'nome'),
                name='uniq_etapa_erro_ajuda_gc_empresa_contexto_nome',
            ),
        ),
        migrations.AddConstraint(
            model_name='anteciparinstalacaoconfig',
            constraint=models.UniqueConstraint(
                fields=('empresa',),
                name='uniq_antecipar_config_empresa',
            ),
        ),
        migrations.AddConstraint(
            model_name='relatoriotratamentoconfig',
            constraint=models.UniqueConstraint(
                fields=('empresa',),
                name='uniq_relatorio_tratamento_config_empresa',
            ),
        ),
    ]
