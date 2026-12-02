"""
Multi-tenant, HistoricoAlteracaoVenda, etapa A (schema): ``empresa_id`` opcional.
Etapa B (0279) preenche; etapa C (0280) torna obrigatório.
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0277_tenant_fila_boas_vindas_etapa_c_empresa_obrigatoria'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='historicoalteracaovenda',
            name='empresa',
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
    ]
