"""
Multi-tenant, satélites da Auditoria, etapa A (schema): Tempo-tratamento,
Ajuda-GC e Antecipar-config ganham ``empresa_id`` opcional. Etapa B (0252)
preenche; etapa C (0253) torna obrigatório e aplica unicidade por empresa.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'anteciparinstalacaoconfig',
    'etapaerroajudagc',
    'pedidoajudagc',
    'anteciparinstalacaosolicitacao',
    'sessaotratamento',
    'relatoriotratamentoconfig',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0250_tenant_auditoria_etapa_c_empresa_obrigatoria'),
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
