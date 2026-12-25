from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0308_qualidade_config_meta_fpd'),
    ]

    operations = [
        migrations.AddField(
            model_name='contratom10',
            name='status_bonus_m10',
            field=models.CharField(
                choices=[
                    ('CONFIRMADO', 'Confirmado'),
                    ('POTENCIAL', 'Potencial'),
                    ('NAO_ELEGIVEL', 'Não elegível'),
                ],
                db_index=True,
                default='NAO_ELEGIVEL',
                help_text='CONFIRMADO / POTENCIAL / NAO_ELEGIVEL',
                max_length=16,
            ),
        ),
        migrations.AddField(
            model_name='qualidadeconfigempresa',
            name='valor_bonus_m10',
            field=models.DecimalField(
                decimal_places=2,
                default=150.0,
                help_text='Valor do bônus M-10 por contrato confirmado.',
                max_digits=10,
            ),
        ),
        migrations.AlterField(
            model_name='contratom10',
            name='elegivel_bonus',
            field=models.BooleanField(
                default=False,
                help_text='True somente quando status_bonus_m10=CONFIRMADO',
            ),
        ),
    ]
