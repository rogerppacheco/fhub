"""Presença multi-tenant, etapa C: empresa obrigatória + unicidades por empresa."""

import django.db.models.deletion
from django.db import migrations, models

MODELOS = (
    'motivoausencia',
    'presenca',
    'confirmacaopresencadia',
    'dianaoutil',
    'loglembretepresencasupervisor',
)


class Migration(migrations.Migration):

    dependencies = [
        ('presenca', '0010_tenant_presenca_etapa_b_vincular_empresa'),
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
            model_name='motivoausencia',
            name='motivo',
            field=models.CharField(max_length=255),
        ),
        migrations.AlterField(
            model_name='dianaoutil',
            name='data',
            field=models.DateField(),
        ),
        migrations.AlterUniqueTogether(
            name='presenca',
            unique_together=set(),
        ),
        migrations.AlterUniqueTogether(
            name='confirmacaopresencadia',
            unique_together=set(),
        ),
        migrations.AlterUniqueTogether(
            name='loglembretepresencasupervisor',
            unique_together=set(),
        ),
        migrations.AddConstraint(
            model_name='motivoausencia',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'motivo'),
                name='uniq_motivo_ausencia_empresa_motivo',
            ),
        ),
        migrations.AddConstraint(
            model_name='presenca',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'colaborador', 'data'),
                name='uniq_presenca_empresa_colaborador_data',
            ),
        ),
        migrations.AddConstraint(
            model_name='confirmacaopresencadia',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'data', 'supervisor'),
                name='uniq_confirmacao_presenca_empresa_data_supervisor',
            ),
        ),
        migrations.AddConstraint(
            model_name='dianaoutil',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'data'),
                name='uniq_dia_nao_util_empresa_data',
            ),
        ),
        migrations.AddConstraint(
            model_name='loglembretepresencasupervisor',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'data', 'slot', 'supervisor'),
                name='uniq_log_lembrete_presenca_empresa_data_slot_sup',
            ),
        ),
    ]
