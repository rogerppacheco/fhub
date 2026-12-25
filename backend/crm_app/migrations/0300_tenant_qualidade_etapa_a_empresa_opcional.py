"""
Qualidade / WhatsApp — etapa A (schema): adiciona empresa opcional (nullable) em
HistoricoEnvioQualidade e WhatsAppIntegracaoConfig.
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("crm_app", "0299_alter_grupodisparo_options_and_more"),
        ("tenants", "0001_initial"),
    ]

    operations = [
        migrations.AddField(
            model_name="historicoenvioqualidade",
            name="empresa",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to="tenants.empresa",
                verbose_name="Empresa",
            ),
        ),
        migrations.AddField(
            model_name="whatsappintegracaoconfig",
            name="empresa",
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to="tenants.empresa",
                verbose_name="Empresa",
            ),
        ),
    ]
