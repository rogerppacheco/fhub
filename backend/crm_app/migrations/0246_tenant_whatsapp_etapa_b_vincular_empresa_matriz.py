"""
Multi-tenant, inbox WhatsApp, etapa B (dados): vincula à empresa correta os
registros sem ``empresa_id``.

- Canal e tag sem empresa → Empresa Matriz Fhub.
- Nota, tarefa e evento → empresa da conversa a que pertencem; se a conversa
  não existir mais, → Matriz.
"""

from django.db import migrations
from django.db.models import OuterRef, Subquery

from tenants.matriz import obter_ou_criar_matriz

CATALOGOS = ('WhatsAppChannel', 'WhatsAppTag')
SATELITES = ('ConversacaoNota', 'ConversacaoTarefa', 'ConversacaoEvento')


def vincular(apps, schema_editor):
    banco = schema_editor.connection.alias
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    Conversa = apps.get_model('crm_app', 'WhatsAppConversation')

    for nome in CATALOGOS:
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)

    empresa_da_conversa = Subquery(
        Conversa.objects.using(banco)
        .filter(pk=OuterRef('conversa_id'))
        .values('empresa_id')[:1]
    )
    for nome in SATELITES:
        Modelo = apps.get_model('crm_app', nome)
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(
            empresa_id=empresa_da_conversa
        )
        Modelo.objects.using(banco).filter(empresa__isnull=True).update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0245_tenant_whatsapp_etapa_a_empresa_opcional'),
    ]

    operations = [
        migrations.RunPython(vincular, migrations.RunPython.noop),
    ]
