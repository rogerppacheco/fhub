"""Conta status FPD fora da forma canônica. Padrão: somente leitura."""
from __future__ import annotations

from django.core.management.base import BaseCommand

from crm_app.fpd_status_mapping import normalizar_ds_status_fpd
from crm_app.models import FaturaM10, ImportacaoFPD


class Command(BaseCommand):
    help = "Dry-run: conta ds_status FPD com caixa divergente. Não grava."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            default=True,
            help="Somente leitura (padrão).",
        )

    def handle(self, *args, **options):
        fat_div = 0
        fat_total = 0
        for bruto in FaturaM10.objects.values_list("ds_status_fatura_fpd", flat=True).iterator():
            fat_total += 1
            canon = normalizar_ds_status_fpd(bruto)
            atual = "" if bruto is None else str(bruto)
            if atual and atual != canon:
                fat_div += 1

        imp_div = 0
        imp_total = 0
        for bruto in ImportacaoFPD.objects.values_list("ds_status_fatura", flat=True).iterator():
            imp_total += 1
            canon = normalizar_ds_status_fpd(bruto)
            atual = "" if bruto is None else str(bruto)
            if atual and atual != canon:
                imp_div += 1

        self.stdout.write(
            f"dry_run=True faturas={fat_total} faturas_caixa_divergente={fat_div} "
            f"importacoes={imp_total} importacoes_caixa_divergente={imp_div}"
        )
