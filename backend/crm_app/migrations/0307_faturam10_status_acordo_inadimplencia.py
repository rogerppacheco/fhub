from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0306_telefonia_hibrido_auditoria'),
    ]

    operations = [
        migrations.AlterField(
            model_name='faturam10',
            name='status',
            field=models.CharField(
                choices=[
                    ('PAGO', 'Pago'),
                    ('NAO_PAGO', 'Não Pago'),
                    ('AGUARDANDO', 'Aguardando Arrecadação'),
                    ('ATRASADO', 'Atrasado'),
                    ('ACORDO_AJUSTE', 'Acordo / Ajuste'),
                    ('CANCELADA_INADIMPLENCIA', 'Cancelada por inadimplência'),
                    ('OUTROS', 'Outros'),
                ],
                default='NAO_PAGO',
                max_length=32,
            ),
        ),
    ]
