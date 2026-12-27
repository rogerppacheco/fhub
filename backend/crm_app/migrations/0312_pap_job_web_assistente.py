# Migration aditiva: canal WEB_ASSISTENTE, idempotência e proteção de retry.
import django.db.models.deletion
from django.conf import settings
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0311_confirmacao_cliente_link'),
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
    ]

    operations = [
        migrations.AddField(
            model_name='papjobfila',
            name='canal_retorno',
            field=models.CharField(
                choices=[('WHATSAPP', 'WhatsApp'), ('WEB_ASSISTENTE', 'Assistente web')],
                db_index=True,
                default='WHATSAPP',
                max_length=20,
            ),
        ),
        migrations.AddField(
            model_name='papjobfila',
            name='chave_idempotencia',
            field=models.CharField(blank=True, max_length=80, null=True),
        ),
        migrations.AddField(
            model_name='papjobfila',
            name='assistente_job',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='pap_jobs',
                to='crm_app.assistentejob',
            ),
        ),
        migrations.AddField(
            model_name='papjobfila',
            name='solicitado_por',
            field=models.ForeignKey(
                blank=True,
                null=True,
                on_delete=django.db.models.deletion.SET_NULL,
                related_name='pap_jobs_solicitados',
                to=settings.AUTH_USER_MODEL,
            ),
        ),
        migrations.AddField(
            model_name='papjobfila',
            name='resultado_json',
            field=models.JSONField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='papjobfila',
            name='etapa_atual',
            field=models.CharField(blank=True, max_length=32, null=True),
        ),
        migrations.AddField(
            model_name='papjobfila',
            name='mfa_expira_em',
            field=models.DateTimeField(blank=True, null=True),
        ),
        migrations.AddField(
            model_name='papjobfila',
            name='nao_reenfileirar_automaticamente',
            field=models.BooleanField(default=False),
        ),
        migrations.AddIndex(
            model_name='papjobfila',
            index=models.Index(fields=['canal_retorno', 'status'], name='crm_pap_job_canal_r_232b8d_idx'),
        ),
        migrations.AddConstraint(
            model_name='papjobfila',
            constraint=models.UniqueConstraint(
                condition=models.Q(('chave_idempotencia__isnull', False)),
                fields=('empresa', 'chave_idempotencia'),
                name='uniq_pap_job_empresa_idempotencia',
            ),
        ),
    ]
