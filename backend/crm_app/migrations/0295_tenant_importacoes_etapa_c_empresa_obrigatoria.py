"""
Importações D2 — etapa C (enforcement): empresa obrigatória.
"""

import django.db.models.deletion
from django.db import migrations, models


MODELOS = (
    'ciclopagamento',
    'areavenda',
    'logimportacaoosab',
    'logimportacaolegado',
    'logimportacaoagendamento',
    'logimportacaochurn',
    'logimportacaodfv',
    'logimportacaogdppreco',
    'gdpprecomunicipio',
    'logimportacaorecompra',
    'logimportacaoestabelecimentocnpj',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0294_tenant_importacoes_etapa_b_vincular_empresa'),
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
    ]
