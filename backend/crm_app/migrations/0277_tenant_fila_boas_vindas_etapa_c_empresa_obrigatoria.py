"""Multi-tenant, FilaEnvioBoasVindas, etapa C: empresa obrigatória."""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0276_tenant_fila_boas_vindas_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='filaenvioboasvindas',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
    ]
