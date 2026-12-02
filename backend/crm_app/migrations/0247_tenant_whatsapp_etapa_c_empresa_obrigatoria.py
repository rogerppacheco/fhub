"""
Multi-tenant, inbox WhatsApp, etapa C (enforcement): com todos os registros já
vinculados pela etapa B (0246), ``empresa_id`` passa a ser obrigatória e a
unicidade de canal (provider+role) e de tag (nome) deixa de valer para o banco
inteiro e passa a valer por empresa.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'whatsappchannel',
    'whatsapptag',
    'conversacaonota',
    'conversacaotarefa',
    'conversacaoevento',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0246_tenant_whatsapp_etapa_b_vincular_empresa_matriz'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        *(
            migrations.AlterField(
                model_name=modelo,
                name='empresa',
                field=models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    to='tenants.empresa',
                    verbose_name='Empresa',
                ),
            )
            for modelo in MODELOS
        ),
        # Novas restrições antes de remover as antigas: não há intervalo sem unicidade.
        migrations.AddConstraint(
            model_name='whatsappchannel',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'provider', 'role'),
                name='uniq_wa_channel_empresa_provider_role',
            ),
        ),
        migrations.AddConstraint(
            model_name='whatsapptag',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'nome'),
                name='uniq_wa_tag_empresa_nome',
            ),
        ),
        migrations.RemoveConstraint(
            model_name='whatsappchannel',
            name='uniq_wa_channel_provider_role',
        ),
        migrations.AlterField(
            model_name='whatsapptag',
            name='nome',
            field=models.CharField(max_length=40),
        ),
    ]
