"""
Multi-tenant Funil Etapa 2 — etapa C (enforcement):

- empresa obrigatória em Bio/Assertiva
- UniqueConstraints por empresa
- ImportacaoChurn.numero_pedido deixa de ser unique global
"""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0285_tenant_funil_bio_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='repescagembioimportacao',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AlterField(
            model_name='repescagembioregistro',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AlterField(
            model_name='repescagembiopedidopap',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AlterField(
            model_name='assertivanomecache',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AlterField(
            model_name='repescagembiopedidopap',
            name='cpf',
            field=models.CharField(db_index=True, help_text='CPF só dígitos', max_length=14),
        ),
        migrations.AlterField(
            model_name='assertivanomecache',
            name='cpf',
            field=models.CharField(db_index=True, help_text='CPF/CNPJ só dígitos', max_length=14),
        ),
        migrations.RemoveConstraint(
            model_name='repescagembioregistro',
            name='uniq_repescagem_bio_etapa',
        ),
        migrations.AddConstraint(
            model_name='repescagembioregistro',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'protocolo', 'origem_digitalizacao', 'data_envio'),
                name='uniq_repescagem_bio_empresa_etapa',
            ),
        ),
        migrations.AddConstraint(
            model_name='repescagembiopedidopap',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'cpf'),
                name='uniq_repescagem_bio_pedido_pap_empresa_cpf',
            ),
        ),
        migrations.AddConstraint(
            model_name='assertivanomecache',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'cpf'),
                name='uniq_assertiva_nome_cache_empresa_cpf',
            ),
        ),
        migrations.AlterField(
            model_name='importacaochurn',
            name='numero_pedido',
            field=models.CharField(
                blank=True,
                db_index=True,
                max_length=50,
                null=True,
                verbose_name='Número do Pedido',
            ),
        ),
        migrations.AddConstraint(
            model_name='importacaochurn',
            constraint=models.UniqueConstraint(
                condition=models.Q(('numero_pedido__isnull', False)),
                fields=('empresa', 'numero_pedido'),
                name='uniq_importacao_churn_empresa_numero_pedido',
            ),
        ),
    ]
