"""
Multi-tenant, Esteira satélites, etapa A: ``empresa_id`` opcional.
Etapa B (0270) preenche; etapa C (0271) torna obrigatório.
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
        ('crm_app', '0268_tenant_onda_cd_etapa_c_empresa_obrigatoria'),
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
