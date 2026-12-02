"""Presença multi-tenant, etapa A: empresa_id opcional."""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'motivoausencia',
    'presenca',
    'confirmacaopresencadia',
    'dianaoutil',
    'loglembretepresencasupervisor',
)


class Migration(migrations.Migration):

    dependencies = [
        ('presenca', '0008_loglembretepresencasupervisor'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name=modelo,
            name='empresa',
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        )
        for modelo in MODELOS
    ]
