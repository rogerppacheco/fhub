from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0302_tenant_qualidade_etapa_c_empresa_obrigatoria'),
    ]

    operations = [
        migrations.AddField(
            model_name='faturam10',
            name='pdf_r2_key',
            field=models.CharField(
                blank=True,
                help_text='Chave opaca do PDF no Cloudflare R2 (fhub/emp_<id>/faturas/...)',
                max_length=255,
                null=True,
            ),
        ),
    ]
