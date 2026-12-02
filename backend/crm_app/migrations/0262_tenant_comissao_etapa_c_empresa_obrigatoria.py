"""Multi-tenant, módulo Comissão, etapa C: empresa obrigatória + unicidades."""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'planovalorescomissao',
    'regracomissao',
    'comissaooperadora',
    'regracomissaofaixa',
    'regracomissaofaixaplano',
    'configcomissaovendedor',
    'configisencaoboletovolume',
    'planovalorescomissaovendedor',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0261_tenant_comissao_etapa_b_vincular_empresa'),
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
            name='regracomissao',
            unique_together=set(),
        ),
        migrations.AddConstraint(
            model_name='regracomissao',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'consultor', 'plano', 'tipo_venda', 'tipo_cliente'),
                name='uniq_regra_comissao_empresa_consultor_plano_tipos',
            ),
        ),
        migrations.AddConstraint(
            model_name='configisencaoboletovolume',
            constraint=models.UniqueConstraint(
                fields=('empresa',),
                name='uniq_config_isencao_boleto_empresa',
            ),
        ),
    ]
