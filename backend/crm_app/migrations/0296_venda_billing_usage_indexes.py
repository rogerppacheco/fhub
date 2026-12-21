"""
Adiciona índices compostos multi-tenant em ``crm_venda`` para acelerar a apuração
e o diagnóstico de cobrança variável (Pedidos PAP + Taxa GROSS de Vendas Instaladas)
sem duplicar os índices legados de ``0066_create_performance_indexes``.
"""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0295_tenant_importacoes_etapa_c_empresa_obrigatoria'),
    ]

    operations = [
        migrations.AddIndex(
            model_name='venda',
            index=models.Index(
                fields=['empresa', 'ativo', 'data_instalacao'],
                name='idx_venda_emp_ativo_dt_inst',
            ),
        ),
        migrations.AddIndex(
            model_name='venda',
            index=models.Index(
                fields=['empresa', 'ativo', 'data_criacao'],
                name='idx_venda_emp_ativo_dt_cria',
            ),
        ),
        migrations.AddIndex(
            model_name='venda',
            index=models.Index(
                fields=['empresa', 'ativo', 'data_pedido'],
                name='idx_venda_emp_ativo_dt_ped',
            ),
        ),
    ]
