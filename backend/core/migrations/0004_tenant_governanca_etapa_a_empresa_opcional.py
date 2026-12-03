"""
Governança D1 (core) — etapa A: DiaFiscal / RegraAutomacao com empresa opcional.
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0003_regraautomacao_and_more'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='diafiscal',
            name='data',
            field=models.DateField(),
        ),
        migrations.AddField(
            model_name='diafiscal',
            name='empresa',
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AddField(
            model_name='regraautomacao',
            name='empresa',
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
    ]
