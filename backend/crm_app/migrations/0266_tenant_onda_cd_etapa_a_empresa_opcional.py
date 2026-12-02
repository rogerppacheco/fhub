"""Onda C leftover + Onda D: etapa A — empresa_id opcional nos models restantes."""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'controlettdiatratado',
    'controlettcreditousodiario',
    'controlettcreditocursorpap',
    'agendamentodisparo',
    'logenvioperformance',
    'safram10',
    'contratom10',
    'faturam10',
    'importacaoosab',
    'importacaoagendamento',
    'importacaorecompra',
    'importacaofpd',
    'importacaochurn',
    'importacaoestabelecimentocnpj',
    'cdoisolicitacao',
    'cdoibloco',
    'fhubapoia',
    'comunicado',
    'documentoconhecimentoia',
    'urlconhecimentoia',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0265_tenant_onda_c_etapa_c_empresa_obrigatoria'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AddField(
            model_name=modelo,
            name='empresa',
            field=models.ForeignKey(
                null=True,
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        )
        for modelo in MODELOS
    ]
