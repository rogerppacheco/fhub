"""
Multi-tenant, HistoricoAlteracaoVenda + MotivoPendencia, etapa C (enforcement):

- ``HistoricoAlteracaoVenda.empresa`` obrigatória.
- ``MotivoPendencia`` ganha UniqueConstraint (empresa, nome).
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0279_tenant_historico_venda_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='historicoalteracaovenda',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AddConstraint(
            model_name='motivopendencia',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'nome'),
                name='uniq_motivo_pendencia_empresa_nome',
            ),
        ),
    ]
