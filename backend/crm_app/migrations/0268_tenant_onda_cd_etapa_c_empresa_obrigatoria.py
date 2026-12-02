"""Onda C leftover + Onda D: etapa C — empresa obrigatória + unicidades por empresa."""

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
        ('crm_app', '0267_tenant_onda_cd_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        *(
            migrations.AlterField(
                model_name=modelo,
                name='empresa',
                field=models.ForeignKey(
                    on_delete=django.db.models.deletion.CASCADE,
                    to='tenants.empresa',
                    verbose_name='Empresa',
                ),
            )
            for modelo in MODELOS
        ),
        migrations.AlterField(
            model_name='controlettcreditocursorpap',
            name='bo_matricula',
            field=models.CharField(
                db_index=True,
                help_text='Matrícula do login BO/PDV cuja lista de vendedores é percorrida.',
                max_length=50,
            ),
        ),
        migrations.AlterField(
            model_name='contratom10',
            name='numero_contrato',
            field=models.CharField(db_index=True, max_length=100),
        ),
        migrations.AlterField(
            model_name='contratom10',
            name='ordem_servico',
            field=models.CharField(
                blank=True,
                db_index=True,
                help_text='O.S para crossover com FPD/Churn',
                max_length=100,
                null=True,
            ),
        ),
        migrations.AlterUniqueTogether(
            name='controlettdiatratado',
            unique_together=set(),
        ),
        migrations.AlterUniqueTogether(
            name='controlettcreditousodiario',
            unique_together=set(),
        ),
        migrations.AddConstraint(
            model_name='controlettdiatratado',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'matricula_vendedor', 'data'),
                name='uniq_controle_tt_dia_empresa_mat_data',
            ),
        ),
        migrations.AddConstraint(
            model_name='controlettcreditousodiario',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'matricula_vendedor', 'data'),
                name='uniq_controle_tt_credito_empresa_mat_data',
            ),
        ),
        migrations.AddConstraint(
            model_name='controlettcreditocursorpap',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'bo_matricula'),
                name='uniq_controle_tt_cursor_empresa_bo',
            ),
        ),
        migrations.AddConstraint(
            model_name='contratom10',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'numero_contrato'),
                name='uniq_contrato_m10_empresa_numero',
            ),
        ),
        migrations.AddConstraint(
            model_name='contratom10',
            constraint=models.UniqueConstraint(
                condition=models.Q(ordem_servico__isnull=False) & ~models.Q(ordem_servico=''),
                fields=('empresa', 'ordem_servico'),
                name='uniq_contrato_m10_empresa_os',
            ),
        ),
    ]
