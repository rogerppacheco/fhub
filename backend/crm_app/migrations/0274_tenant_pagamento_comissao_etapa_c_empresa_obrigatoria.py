"""Multi-tenant, PagamentoComissao*, etapa C: empresa obrigatória + unicidades."""

import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('crm_app', '0273_tenant_pagamento_comissao_etapa_b_vincular_empresa'),
        ('tenants', '0001_initial'),
    ]

    operations = [
        migrations.AlterUniqueTogether(
            name='pagamentocomissao',
            unique_together=set(),
        ),
        migrations.AlterUniqueTogether(
            name='pagamentocomissaoitem',
            unique_together=set(),
        ),
        migrations.AlterField(
            model_name='pagamentocomissao',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AlterField(
            model_name='pagamentocomissaoitem',
            name='empresa',
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                to='tenants.empresa',
                verbose_name='Empresa',
            ),
        ),
        migrations.AddConstraint(
            model_name='pagamentocomissao',
            constraint=models.UniqueConstraint(
                fields=('empresa', 'referencia_ano', 'referencia_mes'),
                name='uniq_pagamento_comissao_empresa_ano_mes',
            ),
        ),
        migrations.AddConstraint(
            model_name='pagamentocomissaoitem',
            constraint=models.UniqueConstraint(
                fields=('pagamento', 'vendedor'),
                name='uniq_pagamento_comissao_item_pagamento_vendedor',
            ),
        ),
    ]
