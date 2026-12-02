"""
Multi-tenant Esteira Etapa 2 — etapa C (enforcement):

- ``PendenciaIndevidaAnexo.empresa`` e ``GrupoDisparo.empresa`` obrigatórias.
- ``UniqueConstraint(empresa, chat_id)`` em GrupoDisparo.
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0282_tenant_esteira_anexo_grupo_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='pendenciaindevidaanexo',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AlterField(
            model_name='grupodisparo',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AddConstraint(
            model_name='grupodisparo',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'chat_id'),
                name='uniq_grupo_disparo_empresa_chat_id',
            ),
        ),
    ]
