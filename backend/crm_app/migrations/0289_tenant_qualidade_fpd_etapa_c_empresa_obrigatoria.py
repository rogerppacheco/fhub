"""
Multi-tenant Qualidade/FPD Etapa 2 — etapa C (enforcement):

``HistoricoBuscaFatura.empresa`` e ``LogImportacaoFPD.empresa`` obrigatórias.
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0288_tenant_qualidade_fpd_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='historicobuscafatura',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AlterField(
            model_name='logimportacaofpd',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
    ]
