"""
Multi-tenant Qualidade/FPD Etapa 2 — etapa A (schema):

``HistoricoBuscaFatura.empresa`` e ``LogImportacaoFPD.empresa`` opcionais.
Etapa B (0288) preenche; etapa C (0289) torna obrigatório.
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0286_tenant_funil_bio_etapa_c_empresa_obrigatoria'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='historicobuscafatura',
            name='empresa',
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AddField(
            model_name='logimportacaofpd',
            name='empresa',
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
    ]
