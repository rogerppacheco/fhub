"""
Multi-tenant, catálogos de vendas, etapa A (schema): Operadora, Plano,
FormaPagamento, StatusCRM, MotivoPendencia e StatusAgendamento ganham a coluna
``empresa_id``, ainda opcional. A etapa B (0243) preenche os registros existentes
e a etapa C (0244) torna a coluna obrigatória e a unicidade, por empresa.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'operadora',
    'plano',
    'formapagamento',
    'statuscrm',
    'motivopendencia',
    'statusagendamento',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0241_tenant_unicidade_por_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name=modelo,
            name='empresa',
            field=models.ForeignKey(null=True, on_delete=django.db.models.deletion.CASCADE, to='tenants.empresa', verbose_name='Empresa'),
        )
        for modelo in MODELOS
    ]
