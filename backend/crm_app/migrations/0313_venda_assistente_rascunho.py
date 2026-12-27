# Migration aditiva: rascunho da venda assistida no navegador.
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0312_pap_job_web_assistente'),
        ('tenants', '0003_empresa_email_financeiro'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.CreateModel(
            name='VendaAssistenteRascunho',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('status', models.CharField(choices=[('RASCUNHO', 'Rascunho'), ('AGUARDANDO_CONFIRMACAO', 'Aguardando confirmação'), ('CONFIRMADO', 'Confirmado'), ('PRONTO_ENVIO', 'Pronto para envio'), ('ENFILEIRADO', 'Enfileirado'), ('EM_EXECUCAO', 'Em execução'), ('AGUARDANDO_MFA', 'Aguardando MFA'), ('CONCLUIDO', 'Concluído'), ('ERRO', 'Erro'), ('CANCELADO', 'Cancelado')], db_index=True, default='RASCUNHO', max_length=32)),
                ('endereco_resumo', models.JSONField(blank=True, default=dict)),
                ('dados_cliente_temp', models.TextField(blank=True, default='')),
                ('chave_idempotencia', models.CharField(blank=True, default='', max_length=80)),
                ('protocolo_exibicao', models.CharField(blank=True, db_index=True, default='', max_length=32)),
                ('ordem_servico', models.CharField(blank=True, default='', max_length=40)),
                ('erro_msg', models.CharField(blank=True, default='', max_length=280)),
                ('expira_em', models.DateTimeField(db_index=True)),
                ('criado_em', models.DateTimeField(auto_now_add=True, db_index=True)),
                ('atualizado_em', models.DateTimeField(auto_now=True)),
                ('confirmacao_link', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='rascunhos_venda', to='crm_app.confirmacaoclientelink')),
                ('criado_por', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name='rascunhos_venda_assistente', to=settings.AUTH_USER_MODEL)),
                ('empresa', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='tenants.empresa', verbose_name='Empresa')),
                ('forma_pagamento', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='rascunhos_assistente', to='crm_app.formapagamento')),
                ('pap_job', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='rascunhos_venda', to='crm_app.papjobfila')),
                ('plano', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='rascunhos_assistente', to='crm_app.plano')),
                ('venda', models.ForeignKey(blank=True, null=True, on_delete=django.db.models.deletion.SET_NULL, related_name='rascunhos_assistente', to='crm_app.venda')),
            ],
            options={
                'db_table': 'crm_venda_assistente_rascunho',
            },
        ),
        migrations.AddIndex(
            model_name='vendaassistenterascunho',
            index=models.Index(fields=['empresa', 'criado_por', '-criado_em'], name='crm_venda_a_empresa_4cbf24_idx'),
        ),
    ]
