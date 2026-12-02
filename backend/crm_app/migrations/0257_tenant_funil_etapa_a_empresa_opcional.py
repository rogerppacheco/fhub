"""
Multi-tenant, módulo Funil, etapa A (schema): modelos do funil/mailing/histórico PAP
ganham ``empresa_id`` opcional. Etapa B (0258) preenche; etapa C (0259) torna obrigatório.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'funilvendawpptentativa',
    'funilvendawppevento',
    'historicopappedido',
    'historicopapbusca',
    'funiltemplateenvio',
    'mailinglote',
    'mailingcontato',
    'mailingenvio',
    'funiltratamento',
    'configdisparofunil',
    'funildisparolote',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0256_tenant_esteira_etapa_c_empresa_obrigatoria'),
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
