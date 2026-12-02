"""
Multi-tenant (dados): vincula à Empresa Matriz Fhub os usuários anteriores ao
multi-tenant, que ficaram sem empresa. A Matriz é criada se não existir.

Usuário sem empresa é global (Diretoria Fhub): enxerga todas as empresas e não
passa pelo paywall. Depois desta migração, só os superusuários continuam globais.
"""

from django.db import migrations

from tenants.matriz import obter_ou_criar_matriz


def vincular_a_matriz(apps, schema_editor):
    banco = schema_editor.connection.alias
    Usuario = apps.get_model('usuarios', 'Usuario')
    legados = Usuario.objects.using(banco).filter(empresa__isnull=True, is_superuser=False)
    if not legados.exists():
        return
    matriz = obter_ou_criar_matriz(apps.get_model('tenants', 'Empresa'), banco)
    legados.update(empresa=matriz)


class Migration(migrations.Migration):

    dependencies = [
        ('tenants', '0001_initial'),
        ('usuarios', '0037_usuario_empresa'),
    ]

    operations = [
        # Na volta não há o que desfazer: não se sabe quem era global antes.
        migrations.RunPython(vincular_a_matriz, migrations.RunPython.noop),
    ]
