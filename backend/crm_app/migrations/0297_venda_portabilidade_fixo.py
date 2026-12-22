from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0296_venda_billing_usage_indexes'),
    ]

    operations = [
        migrations.AddField(
            model_name='venda',
            name='tem_portabilidade_fixo',
            field=models.BooleanField(default=False, verbose_name='Portabilidade de Fixo'),
        ),
        migrations.AddField(
            model_name='venda',
            name='numero_fixo_portabilidade',
            field=models.CharField(
                blank=True,
                max_length=20,
                null=True,
                verbose_name='Número Fixo para Portabilidade',
            ),
        ),
    ]
