"""
Governança D1 — etapa C (enforcement): empresa obrigatória + constraints.
"""

import django.db.models.deletion
from django.db import migrations, models


MODELOS = (
    'cidadeofertaespecial',
    'campanha',
    'lancamentofinanceiro',
    'papboemuso',
    'historicoconsultaautomacaopap',
    'whatsappiaconfig',
    'whatsapptelefonesemia',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0291_tenant_governanca_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        *[
            migrations.AlterField(
                model_name=nome,
                name='empresa',
                field=models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    to='tenants.empresa',
                    verbose_name='Empresa',
                ),
            )
            for nome in MODELOS
        ],
        migrations.AddConstraint(
            model_name='cidadeofertaespecial',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'uf', 'municipio_normalizado'),
                name='uniq_cidade_oferta_especial_empresa_uf_municipio',
            ),
        ),
        migrations.AddConstraint(
            model_name='campanha',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'nome'),
                name='uniq_campanha_empresa_nome',
            ),
        ),
        migrations.AddConstraint(
            model_name='whatsappiaconfig',
            constraint=models.UniqueConstraint(
                fields=('empresa',),
                name='uniq_whatsapp_ia_config_empresa',
            ),
        ),
        migrations.AddConstraint(
            model_name='whatsapptelefonesemia',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'telefone'),
                name='uniq_whatsapp_telefone_sem_ia_empresa_tel',
            ),
        ),
    ]
