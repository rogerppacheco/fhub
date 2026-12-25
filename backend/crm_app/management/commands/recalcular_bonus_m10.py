"""Recalcula status_bonus_m10. Padrão: dry-run, só contagens."""
from __future__ import annotations

from collections import defaultdict

from django.core.management.base import BaseCommand

from crm_app.models import ContratoM10
from crm_app.services.qualidade_service import classificar_status_bonus_m10
from tenants.models import Empresa
from tenants.utils import tenant_context


class Command(BaseCommand):
    help = "Conta CONFIRMADO/POTENCIAL/NAO_ELEGIVEL por empresa. Sem --aplicar, não grava."

    def add_arguments(self, parser):
        parser.add_argument("--dry-run", action="store_true", default=True)
        parser.add_argument(
            "--aplicar",
            action="store_true",
            help="Grava status_bonus_m10 e elegivel_bonus. Não usar em produção sem revisão.",
        )

    def handle(self, *args, **options):
        aplicar = bool(options.get("aplicar"))
        for empresa in Empresa.objects.filter(ativo=True).order_by("id"):
            contagens = defaultdict(int)
            with tenant_context(empresa):
                qs = ContratoM10.objects.all().prefetch_related("faturas")
                for contrato in qs.iterator(chunk_size=200):
                    status = classificar_status_bonus_m10(contrato)
                    contagens[status] += 1
                    if aplicar:
                        contrato.calcular_elegibilidade()
            self.stdout.write(
                f"empresa_id={empresa.id} dry_run={not aplicar} "
                f"CONFIRMADO={contagens['CONFIRMADO']} "
                f"POTENCIAL={contagens['POTENCIAL']} "
                f"NAO_ELEGIVEL={contagens['NAO_ELEGIVEL']}"
            )
