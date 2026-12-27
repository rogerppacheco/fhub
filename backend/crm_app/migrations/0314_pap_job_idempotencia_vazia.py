# Ajuste da unique parcial: ignora NULL e string vazia, sem afetar jobs legados.
from django.db import migrations, models


def _esvaziar_chave_em_branco(apps, schema_editor) -> None:
    PapJobFila = apps.get_model('crm_app', 'PapJobFila')
    PapJobFila.objects.filter(chave_idempotencia='').update(chave_idempotencia=None)


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0313_venda_assistente_rascunho'),
    ]

    operations = [
        migrations.RunPython(_esvaziar_chave_em_branco, migrations.RunPython.noop),
        migrations.RemoveConstraint(
            model_name='papjobfila',
            name='uniq_pap_job_empresa_idempotencia',
        ),
        migrations.AddConstraint(
            model_name='papjobfila',
            constraint=models.UniqueConstraint(
                condition=models.Q(('chave_idempotencia__isnull', False))
                & ~models.Q(('chave_idempotencia', '')),
                fields=('empresa', 'chave_idempotencia'),
                name='uniq_pap_job_empresa_idempotencia',
            ),
        ),
    ]
