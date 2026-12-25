"""
Qualidade / WhatsApp — etapa C (enforcement): empresa NOT NULL, índice composto e
UniqueConstraint por empresa em WhatsAppIntegracaoConfig.
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("crm_app", "0301_tenant_qualidade_etapa_b_backfill_empresa"),
        ("tenants", "0001_initial"),
    ]

    operations = [
        migrations.AlterField(
            model_name="historicoenvioqualidade",
            name="empresa",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to="tenants.empresa",
                verbose_name="Empresa",
            ),
        ),
        migrations.AlterField(
            model_name="whatsappintegracaoconfig",
            name="empresa",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to="tenants.empresa",
                verbose_name="Empresa",
            ),
        ),
        migrations.AddIndex(
            model_name="historicoenvioqualidade",
            index=models.Index(
                fields=["empresa", "-criado_em", "canal"],
                name="crm_app_his_emp_dt_cn_idx",
            ),
        ),
        migrations.AddConstraint(
            model_name="whatsappintegracaoconfig",
            constraint=models.UniqueConstraint(
                fields=("empresa",),
                name="uniq_whatsapp_integracao_config_empresa",
            ),
        ),
    ]
