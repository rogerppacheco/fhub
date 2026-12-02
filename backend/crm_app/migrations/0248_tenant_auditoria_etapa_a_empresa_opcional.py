"""
Multi-tenant, módulo Auditoria, etapa A (schema): AuditoriaLigacao,
AuditoriaSemSlotGC e DemandaInclusaoViabilidade ganham a coluna ``empresa_id``,
ainda opcional. A etapa B (0249) preenche os registros existentes e a etapa C
(0250) torna a coluna obrigatória e a unicidade de protocolo, por empresa.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'auditorialigacao',
    'auditoriasemslotgc',
    'demandainclusaoviabilidade',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0247_tenant_whatsapp_etapa_c_empresa_obrigatoria'),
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
