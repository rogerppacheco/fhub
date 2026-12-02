"""
Multi-tenant, módulo Esteira, etapa C (enforcement): ``empresa_id`` obrigatória;
config única por empresa; CPF de débito Nio único por empresa.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'listaagendamentovendedorenviado',
    'listaagendamentovendedorsessao',
    'esteiravendasconfig',
    'vendaesteiraevento',
    'pendenciaindevidaregistro',
    'syncstatusesteiraexecucao',
    'nioreagendamentoexecucao',
    'nioreagendamentoitem',
    'churnconsultadebitolote',
    'churnconsultadebitonio',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0255_tenant_esteira_etapa_b_vincular_empresa'),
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
            model_name='churnconsultadebitonio',
            name='cpf',
            field=models.CharField(db_index=True, max_length=14),
        ),
        migrations.AddConstraint(
            model_name='esteiravendasconfig',
            constraint=models.UniqueConstraint(
                fields=('empresa',),
                name='uniq_esteira_vendas_config_empresa',
            ),
        ),
        migrations.AddConstraint(
            model_name='churnconsultadebitonio',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'cpf'),
                name='uniq_churn_debito_nio_empresa_cpf',
            ),
        ),
    ]
