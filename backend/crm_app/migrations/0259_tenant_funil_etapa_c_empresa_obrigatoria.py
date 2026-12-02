"""
Multi-tenant, módulo Funil, etapa C: ``empresa_id`` obrigatória e unicidades por empresa.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'funilvendawpptentativa',
    'funilvendawppevento',
    'historicopappedido',
    'historicopapbusca',
    'funiltemplateenvio',
    'mailinglote',
    'mailingcontato',
    'mailingenvio',
    'funiltratamento',
    'configdisparofunil',
    'funildisparolote',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0258_tenant_funil_etapa_b_vincular_empresa'),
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
        migrations.AlterField(
            model_name='historicopappedido',
            name='numero_pedido',
            field=models.CharField(db_index=True, max_length=40),
        ),
        migrations.AlterField(
            model_name='configdisparofunil',
            name='aba',
            field=models.CharField(db_index=True, max_length=16),
        ),
        migrations.RemoveConstraint(
            model_name='funiltratamento',
            name='uniq_funil_tratamento_aba_ref',
        ),
        migrations.AddConstraint(
            model_name='historicopappedido',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'numero_pedido'),
                name='uniq_historico_pap_pedido_empresa_numero',
            ),
        ),
        migrations.AddConstraint(
            model_name='funiltratamento',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'aba', 'ref_id'),
                name='uniq_funil_tratamento_empresa_aba_ref',
            ),
        ),
        migrations.AddConstraint(
            model_name='configdisparofunil',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'aba'),
                name='uniq_config_disparo_funil_empresa_aba',
            ),
        ),
    ]
