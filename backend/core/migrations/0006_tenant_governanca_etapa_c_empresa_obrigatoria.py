"""
Governança D1 (core) — etapa C: empresa obrigatória + unique (empresa, data).
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0005_tenant_governanca_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='diafiscal',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AlterField(
            model_name='regraautomacao',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AddConstraint(
            model_name='diafiscal',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'data'),
                name='uniq_dia_fiscal_empresa_data',
            ),
        ),
    ]
