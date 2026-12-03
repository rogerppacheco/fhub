"""
Governança D1 — etapa A (schema): empresa opcional nos models ainda globais.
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
        ('crm_app', '0289_tenant_qualidade_fpd_etapa_c_empresa_obrigatoria'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.RemoveConstraint(
            model_name='cidadeofertaespecial',
            name='uniq_cidade_oferta_especial_uf_municipio',
        ),
        migrations.AlterField(
            model_name='campanha',
            name='nome',
            field=models.CharField(max_length=100),
        ),
        migrations.AlterField(
            model_name='whatsapptelefonesemia',
            name='telefone',
            field=models.CharField(
                help_text='Somente dígitos (ex.: 5511999998888 ou 11999998888).',
                max_length=20,
                verbose_name='Telefone',
            ),
        ),
        *[
            migrations.AddField(
                model_name=nome,
                name='empresa',
                field=models.ForeignKey(
                    null=True,
                    on_delete=django.db.models.deletion.CASCADE,
                    to='tenants.empresa',
                    verbose_name='Empresa',
                ),
            )
            for nome in MODELOS
        ],
    ]
