"""Governança: CredencialRoboPAP etapa A — empresa opcional."""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('usuarios', '0038_vincular_usuarios_legados_a_matriz'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='credencialrobopap',
            name='empresa',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
    ]
