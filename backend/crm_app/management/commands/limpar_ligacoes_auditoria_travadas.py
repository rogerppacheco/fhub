"""
Management command para listar ou encerrar ligações de auditoria travadas em
INICIADA/PROCESSANDO além do TTL (ou com provider_call_id 'sem_id_%').

Uso seguro: passe --dry-run (ou omita --apply) para apenas inspecionar.
"""
from datetime import timedelta

from django.core.management.base import BaseCommand
from django.db.models import Q
from django.utils import timezone

from crm_app.models import AuditoriaLigacao
from tenants.utils import empresas_ativas_para_job, tenant_context


class Command(BaseCommand):
    help = "Lista ou encerra ligações de auditoria travadas (INICIADA/PROCESSANDO expiradas ou sem_id_*)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            default=False,
            help="Apenas contabiliza sem alterar registros no banco.",
        )
        parser.add_argument(
            "--apply",
            action="store_true",
            default=False,
            help="Efetiva o encerramento (status=ERRO). Sem --apply, roda em modo simulação.",
        )
        parser.add_argument(
            "--empresa-id",
            type=int,
            default=None,
            help="Restringe a uma empresa específica.",
        )
        parser.add_argument(
            "--max-age-hours",
            type=int,
            default=24,
            help="Idade máxima em horas para considerar uma ligação travada (default: 24).",
        )

    def handle(self, *args, **options):
        dry_run = bool(options["dry_run"]) or not bool(options["apply"])
        empresa_id = options["empresa_id"]
        max_age_hours = max(1, int(options["max_age_hours"]))
        now = timezone.now()
        cutoff = now - timedelta(hours=max_age_hours)

        empresas = empresas_ativas_para_job(empresa_id=empresa_id)
        total_candidatas = 0
        total_atualizadas = 0

        for empresa in empresas:
            with tenant_context(empresa):
                qs = AuditoriaLigacao.objects.filter(
                    status__in=["INICIADA", "PROCESSANDO"],
                ).filter(
                    Q(criado_em__lt=cutoff)
                    | Q(provider_call_id__istartswith="sem_id_")
                    | Q(provider_call_id="")
                )
                qtd = qs.count()
                total_candidatas += qtd
                if dry_run:
                    self.stdout.write(
                        f"[DRY-RUN] empresa={empresa.slug} (id={empresa.id}) candidatas={qtd}"
                    )
                else:
                    atualizadas = qs.update(
                        status="ERRO",
                        status_chamada_provedor="EXPIRADA_LIMPEZA_MANUAL",
                        finalizado_em=now,
                        atualizado_em=now,
                    )
                    total_atualizadas += atualizadas
                    self.stdout.write(
                        f"[APPLY] empresa={empresa.slug} (id={empresa.id}) encerradas={atualizadas}"
                    )

        modo = "DRY-RUN" if dry_run else "APPLY"
        self.stdout.write(
            self.style.SUCCESS(
                f"[{modo}] Concluído: candidatas={total_candidatas} encerradas={total_atualizadas}"
            )
        )
