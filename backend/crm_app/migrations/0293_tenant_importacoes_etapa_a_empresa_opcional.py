"""
Importações D2 — etapa A (schema): empresa opcional nos models ainda globais.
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
        ('crm_app', '0292_tenant_governanca_etapa_c_empresa_obrigatoria'),
        ('tenants', '0001_initial'),
    ]

    operations = [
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
