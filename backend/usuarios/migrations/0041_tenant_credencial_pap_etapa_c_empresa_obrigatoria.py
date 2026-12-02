"""Governança: CredencialRoboPAP etapa C — empresa obrigatória + unicidade."""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('usuarios', '0040_tenant_credencial_pap_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='credencialrobopap',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AddConstraint(
            model_name='credencialrobopap',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'funcao', 'matricula'),
                name='uniq_credencial_pap_empresa_funcao_matricula',
            ),
        ),
    ]
