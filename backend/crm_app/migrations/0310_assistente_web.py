# Generated manually for the web assistant MVP.

import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0309_bonus_m10_tres_estados'),
        ('tenants', '0003_empresa_email_financeiro'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='AssistenteJob',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('comando', models.CharField(db_index=True, max_length=32)),
                ('status', models.CharField(choices=[('PENDENTE', 'Pendente'), ('EM_EXECUCAO', 'Em execução'), ('CONCLUIDO', 'Concluído'), ('ERRO', 'Erro')], db_index=True, default='PENDENTE', max_length=16)),
                ('parametros_mascarados', models.JSONField(blank=True, default=dict)),
                ('parametros_execucao', models.JSONField(blank=True, default=dict)),
                ('resultado', models.JSONField(blank=True, default=dict)),
                ('erro_msg', models.CharField(blank=True, default='', max_length=500)),
                ('task_id', models.CharField(blank=True, default='', max_length=64)),
                ('criado_em', models.DateTimeField(auto_now_add=True, db_index=True)),
                ('atualizado_em', models.DateTimeField(auto_now=True)),
                ('concluido_em', models.DateTimeField(blank=True, null=True)),
                ('empresa', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='tenants.empresa', verbose_name='Empresa')),
                ('usuario', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='assistente_jobs', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'db_table': 'crm_assistente_job',
            },
        ),
        migrations.CreateModel(
            name='AssistenteMensagem',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('papel', models.CharField(choices=[('USER', 'Usuário'), ('ASSISTANT', 'Assistente')], max_length=16)),
                ('comando', models.CharField(blank=True, default='', max_length=32)),
                ('texto_usuario', models.TextField(blank=True, default='')),
                ('resposta_estruturada', models.JSONField(blank=True, default=dict)),
                ('criado_em', models.DateTimeField(auto_now_add=True, db_index=True)),
                ('empresa', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='tenants.empresa', verbose_name='Empresa')),
                ('job', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='mensagens', to='crm_app.assistentejob')),
                ('usuario', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='assistente_mensagens', to=settings.AUTH_USER_MODEL)),
            ],
            options={
                'db_table': 'crm_assistente_mensagem',
                'ordering': ['criado_em'],
            },
        ),
        migrations.AddIndex(
            model_name='assistentejob',
            index=models.Index(fields=['empresa', 'usuario', '-criado_em'], name='crm_assiste_empresa_d3b73b_idx'),
        ),
        migrations.AddIndex(
            model_name='assistentemensagem',
            index=models.Index(fields=['empresa', 'usuario', '-criado_em'], name='crm_assiste_empresa_48437f_idx'),
        ),
    ]
