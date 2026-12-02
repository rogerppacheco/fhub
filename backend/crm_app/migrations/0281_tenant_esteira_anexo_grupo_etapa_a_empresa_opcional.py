"""
Multi-tenant Esteira Etapa 2 — etapa A (schema):

``PendenciaIndevidaAnexo.empresa`` e ``GrupoDisparo.empresa`` opcionais.
Etapa B (0282) preenche; etapa C (0283) torna obrigatório + unique chat_id.
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0280_tenant_historico_venda_etapa_c_empresa_obrigatoria'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name='pendenciaindevidaanexo',
            name='empresa',
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AddField(
            model_name='grupodisparo',
            name='empresa',
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
    ]
