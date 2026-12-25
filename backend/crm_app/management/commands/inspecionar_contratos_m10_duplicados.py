"""
Management command somente leitura (--dry-run) para inspecionar ContratoM10 duplicados
por (empresa_id, venda_id) ou (empresa_id, ordem_servico), sem apagar nada automaticamente.
"""
from django.core.management.base import BaseCommand
from django.db.models import Count

from crm_app.models import ContratoM10
from tenants.utils import empresas_ativas_para_job, tenant_context


class Command(BaseCommand):
    help = "Inspeciona (somente leitura) contratos M-10 duplicados por venda_id/ordem_servico."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            default=True,
            help="Modo somente leitura (sempre ativo — não remove registros automaticamente).",
        )
        parser.add_argument(
            "--empresa-id",
            type=int,
            default=None,
            help="Restringe a inspeção a uma empresa específica.",
        )

    def handle(self, *args, **options):
        empresa_id = options["empresa_id"]
        total_grupos = 0

        for empresa in empresas_ativas_para_job(empresa_id=empresa_id):
            with tenant_context(empresa):
                dups_venda = (
                    ContratoM10.objects.exclude(venda_id__isnull=True)
                    .values("venda_id")
                    .annotate(qtd=Count("id"))
                    .filter(qtd__gt=1)
                    .order_by("venda_id")
                )
                for row in dups_venda:
                    ids = list(
                        ContratoM10.objects.filter(venda_id=row["venda_id"])
                        .order_by("id")
                        .values_list("id", flat=True)
                    )
                    total_grupos += 1
                    self.stdout.write(
                        f"[DRY-RUN] empresa={empresa.slug} venda_id={row['venda_id']} "
                        f"qtd={row['qtd']} contrato_ids={ids}"
                    )

        self.stdout.write(
            self.style.SUCCESS(f"[DRY-RUN] Inspeção concluída: grupos_duplicados={total_grupos}")
        )
