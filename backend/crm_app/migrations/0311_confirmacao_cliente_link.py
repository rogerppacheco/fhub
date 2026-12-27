import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0310_assistente_web'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='ConfirmacaoClienteLink',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('protocolo', models.CharField(db_index=True, max_length=32)),
                ('token_hash', models.CharField(max_length=64, unique=True)),
                ('resumo_exibicao', models.JSONField(blank=True, default=dict)),
                ('status', models.CharField(choices=[('PENDENTE', 'Pendente'), ('CONFIRMADO', 'Confirmado'), ('RECUSADO', 'Recusado'), ('EXPIRADO', 'Expirado')], db_index=True, default='PENDENTE', max_length=16)),
                ('expira_em', models.DateTimeField(db_index=True)),
                ('respondido_em', models.DateTimeField(blank=True, null=True)),
                ('motivo_recusa', models.CharField(blank=True, default='', max_length=280)),
                ('criado_em', models.DateTimeField(auto_now_add=True, db_index=True)),
                ('atualizado_em', models.DateTimeField(auto_now=True)),
                ('criado_por', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='confirmacoes_cliente', to=settings.AUTH_USER_MODEL)),
                ('empresa', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='tenants.empresa', verbose_name='Empresa')),
                ('venda', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='confirmacoes_publicas', to='crm_app.venda')),
            ],
            options={
                'db_table': 'crm_confirmacao_cliente_link',
            },
        ),
        migrations.AddIndex(
            model_name='confirmacaoclientelink',
            index=models.Index(fields=['empresa', 'criado_por', '-criado_em'], name='crm_confirm_empresa_370b1f_idx'),
        ),
    ]
