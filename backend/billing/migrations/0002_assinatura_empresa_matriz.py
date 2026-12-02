"""
Dá à Empresa Matriz Fhub uma assinatura ativa no plano padrão.

A Matriz é criada por migração de dados, sem passar pelo onboarding, e por isso
nasceu sem assinatura — o que a deixaria atrás do paywall. Uma assinatura que já
exista para ela é preservada como está.
"""
from django.db import migrations
from django.utils import timezone

from billing.services import PLANO_PADRAO_NOME, PLANO_PADRAO_VALORES_INICIAIS
from tenants.matriz import obter_ou_criar_matriz

STATUS_ATIVA = 'active'


def criar_assinatura_da_matriz(apps, schema_editor):
    banco = schema_editor.connection.alias
    Plano = apps.get_model('billing', 'Plano')
    Assinatura = apps.get_model('billing', 'Assinatura')

    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    plano, _ = Plano.objects.using(banco).get_or_create(
        nome=PLANO_PADRAO_NOME, defaults=PLANO_PADRAO_VALORES_INICIAIS
    )
    Assinatura.objects.using(banco).get_or_create(
        empresa=matriz,
        defaults={
            'plano': plano,
            'status': STATUS_ATIVA,
            'data_vencimento': timezone.localdate(),
        },
    )


class Migration(migrations.Migration):

    dependencies = [
        ('billing', '0001_initial'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.RunPython(criar_assinatura_da_matriz, migrations.RunPython.noop),
    ]
