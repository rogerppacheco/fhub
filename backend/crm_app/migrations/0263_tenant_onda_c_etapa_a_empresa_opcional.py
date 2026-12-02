"""Onda C (Boas Vindas + Qualidade foco): etapa A — empresa_id opcional."""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'statusboasvindas',
    'boasvindasenviado',
    'mensagemclienteboasvindas',
    'qualidadefocotratamento',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0262_tenant_comissao_etapa_c_empresa_obrigatoria'),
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
