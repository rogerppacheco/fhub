"""Onda C: etapa C — empresa obrigatória + unicidades."""

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models

MODELOS = (
    'statusboasvindas',
    'boasvindasenviado',
    'mensagemclienteboasvindas',
    'qualidadefocotratamento',
)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0264_tenant_onda_c_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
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
            model_name='statusboasvindas',
            name='codigo',
            field=models.CharField(db_index=True, max_length=30),
        ),
        migrations.AlterField(
            model_name='qualidadefocotratamento',
            name='usuario',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name='qualidade_foco_tratamento',
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddConstraint(
            model_name='statusboasvindas',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'codigo'),
                name='uniq_status_boas_vindas_empresa_codigo',
            ),
        ),
        migrations.AddConstraint(
            model_name='qualidadefocotratamento',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'usuario'),
                name='uniq_qualidade_foco_empresa_usuario',
            ),
        ),
    ]
