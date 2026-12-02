"""
Multi-tenant, inbox WhatsApp, etapa A (schema): WhatsAppChannel, WhatsAppTag,
ConversacaoNota, ConversacaoTarefa e ConversacaoEvento ganham a coluna
``empresa_id``, ainda opcional. A etapa B (0246) preenche os registros existentes
e a etapa C (0247) torna a coluna obrigatória e a unicidade, por empresa.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'whatsappchannel',
    'whatsapptag',
    'conversacaonota',
    'conversacaotarefa',
    'conversacaoevento',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0244_tenant_catalogos_etapa_c_empresa_obrigatoria'),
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
