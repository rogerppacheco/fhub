"""
Multi-tenant, Esteira satélites, etapa C: ``empresa_id`` obrigatória.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'pendenciaclientemsgenviada',
    'lembreteinstalacaoenviado',
    'possoanteciparvendedorenviado',
    'possoreagendarconsultorsessao',
    'reagendamentoclientesessao',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0270_tenant_esteira_satelites_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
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
    ]
