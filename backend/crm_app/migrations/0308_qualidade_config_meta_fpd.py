from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0307_faturam10_status_acordo_inadimplencia'),
        ('tenants', '0003_empresa_email_financeiro'),
    ]

    operations = [
        migrations.CreateModel(
            name='QualidadeConfigEmpresa',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('meta_fpd_pct', models.DecimalField(decimal_places=2, default=11.0, help_text='Meta de FPD (%) comparada só às faturas vencidas/liquidadas.', max_digits=5)),
                ('atualizado_em', models.DateTimeField(auto_now=True)),
                ('empresa', models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='tenants.empresa', verbose_name='Empresa')),
            ],
            options={
                'verbose_name': 'Configuração de Qualidade',
                'verbose_name_plural': 'Configurações de Qualidade',
                'db_table': 'crm_qualidade_config_empresa',
            },
        ),
        migrations.AddConstraint(
            model_name='qualidadeconfigempresa',
            constraint=models.UniqueConstraint(fields=('empresa',), name='uniq_qualidade_config_empresa'),
        ),
    ]
