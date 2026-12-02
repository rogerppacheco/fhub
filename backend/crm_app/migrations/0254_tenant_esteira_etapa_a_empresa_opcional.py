"""
Multi-tenant, módulo Esteira, etapa A (schema): modelos da esteira ganham
``empresa_id`` opcional. Etapa B (0255) preenche; etapa C (0256) torna obrigatório.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'listaagendamentovendedorenviado',
    'listaagendamentovendedorsessao',
    'esteiravendasconfig',
    'vendaesteiraevento',
    'pendenciaindevidaregistro',
    'syncstatusesteiraexecucao',
    'nioreagendamentoexecucao',
    'nioreagendamentoitem',
    'churnconsultadebitolote',
    'churnconsultadebitonio',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0253_tenant_satelites_auditoria_etapa_c_empresa_obrigatoria'),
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
