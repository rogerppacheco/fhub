# Migration manual isolada exclusivamente para PapJobFila.empresa (multitenant PAP).
# Alterações pendentes em outros modelos de crm_app (grupodisparo, configdisparofunil,
# conversacaoevento) foram mantidas fora deste escopo intencionalmente.

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("crm_app", "0297_venda_portabilidade_fixo"),
        ("tenants", "0003_empresa_email_financeiro"),
    ]

    operations = [
        migrations.AddField(
            model_name="papjobfila",
            name="empresa",
            field=models.ForeignKey(
                blank=True,
                db_index=True,
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                related_name="pap_jobs_fila",
                to="tenants.empresa",
            ),
        ),
    ]
