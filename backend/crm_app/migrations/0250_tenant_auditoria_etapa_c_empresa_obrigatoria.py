"""
Multi-tenant, módulo Auditoria, etapa C (enforcement): com todos os registros já
vinculados pela etapa B (0249), ``empresa_id`` passa a ser obrigatória e a
unicidade de ``protocolo`` em DemandaInclusaoViabilidade deixa de valer para o
banco inteiro e passa a valer por empresa.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'auditorialigacao',
    'auditoriasemslotgc',
    'demandainclusaoviabilidade',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0249_tenant_auditoria_etapa_b_vincular_empresa_matriz'),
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
            model_name='demandainclusaoviabilidade',
            name='protocolo',
            field=models.CharField(db_index=True, max_length=32),
        ),
        migrations.AddConstraint(
            model_name='demandainclusaoviabilidade',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'protocolo'),
                name='uniq_demanda_inclusao_empresa_protocolo',
            ),
        ),
    ]
