"""
Multi-tenant, catálogos de vendas, etapa C (enforcement): com todos os registros
já vinculados a uma empresa pela etapa B (0243), ``empresa_id`` passa a ser
obrigatória em Operadora, Plano, FormaPagamento, StatusCRM, MotivoPendencia e
StatusAgendamento, e a unicidade de nome/CNPJ deixa de valer para o banco inteiro
e passa a valer por empresa. As restrições novas entram antes de as antigas
saírem, para não haver intervalo sem unicidade.
"""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'operadora',
    'plano',
    'formapagamento',
    'statuscrm',
    'motivopendencia',
    'statusagendamento',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0243_tenant_catalogos_etapa_b_vincular_empresa_matriz'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        *(
            migrations.AlterField(
                model_name=modelo,
                name='empresa',
                field=models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='tenants.empresa', verbose_name='Empresa'),
            )
            for modelo in MODELOS
        ),
        migrations.AddConstraint(
            model_name='operadora',
            constraint=models.UniqueConstraint(fields=('empresa', 'nome'), name='uniq_operadora_empresa_nome'),
        ),
        migrations.AddConstraint(
            model_name='operadora',
            constraint=models.UniqueConstraint(fields=('empresa', 'cnpj'), name='uniq_operadora_empresa_cnpj'),
        ),
        migrations.AddConstraint(
            model_name='formapagamento',
            constraint=models.UniqueConstraint(fields=('empresa', 'nome'), name='uniq_forma_pagamento_empresa_nome'),
        ),
        migrations.AddConstraint(
            model_name='statuscrm',
            constraint=models.UniqueConstraint(fields=('empresa', 'nome', 'tipo'), name='uniq_status_crm_empresa_nome_tipo'),
        ),
        migrations.AddConstraint(
            model_name='statusagendamento',
            constraint=models.UniqueConstraint(fields=('empresa', 'nome'), name='uniq_status_agendamento_empresa_nome'),
        ),
        migrations.AlterField(
            model_name='operadora',
            name='nome',
            field=models.CharField(max_length=100),
        ),
        migrations.AlterField(
            model_name='operadora',
            name='cnpj',
            field=models.CharField(blank=True, max_length=18, null=True),
        ),
        migrations.AlterField(
            model_name='formapagamento',
            name='nome',
            field=models.CharField(max_length=100),
        ),
        migrations.AlterField(
            model_name='statusagendamento',
            name='nome',
            field=models.CharField(max_length=100),
        ),
        migrations.AlterUniqueTogether(
            name='statuscrm',
            unique_together=set(),
        ),
    ]
