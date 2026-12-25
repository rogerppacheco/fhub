"""
Management command (esqueleto seguro) para copiar gravações legadas no R2
para o prefixo isolado fhub/emp_<id>/auditoria_ligacoes/venda_<id>/<uuid>.<ext>.

NUNCA deleta objetos originais nem altera ACL pública do bucket compartilhado.
Por padrão executa em modo --dry-run.
"""
import urllib.parse

from django.core.management.base import BaseCommand

from crm_app.cloudflare_r2_service import (
    CloudflareR2Storage,
    build_fhub_auditoria_recording_key,
    is_fhub_r2_key,
)
from crm_app.models import AuditoriaLigacao
from tenants.utils import empresas_ativas_para_job, tenant_context


def _extrair_chave_legada(url: str) -> str:
    parsed = urllib.parse.urlparse((url or "").strip())
    return urllib.parse.unquote((parsed.path or "").lstrip("/"))


class Command(BaseCommand):
    help = "Copia gravações r2.dev legadas para o prefixo isolado fhub/emp_<id>/ (sem deletar originais)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dry-run",
            action="store_true",
            default=False,
            help="Apenas simula sem copiar objetos nem atualizar o banco.",
        )
        parser.add_argument(
            "--apply",
            action="store_true",
            default=False,
            help="Executa copy_object mantendo os originais intactos.",
        )
        parser.add_argument(
            "--empresa-id",
            type=int,
            default=None,
            help="Restringe a uma empresa específica.",
        )
        parser.add_argument(
            "--limite",
            type=int,
            default=100,
            help="Máximo de objetos por execução (default: 100).",
        )

    def handle(self, *args, **options):
        dry_run = bool(options["dry_run"]) or not bool(options["apply"])
        empresa_id = options["empresa_id"]
        limite = max(1, int(options["limite"]))

        storage = None if dry_run else CloudflareR2Storage()
        total_candidatos = 0
        total_copiados = 0

        for empresa in empresas_ativas_para_job(empresa_id=empresa_id):
            with tenant_context(empresa):
                qs = (
                    AuditoriaLigacao.objects.filter(
                        link_gravacao_onedrive__icontains="r2.dev"
                    )
                    .exclude(link_gravacao_onedrive__istartswith="fhub/emp_")
                    .order_by("id")[:limite]
                )
                for lig in qs:
                    link = (lig.link_gravacao_onedrive or "").strip()
                    if not link or is_fhub_r2_key(link):
                        continue
                    src_key = _extrair_chave_legada(link)
                    if not src_key:
                        continue
                    ext = "." + src_key.rsplit(".", 1)[-1].lower() if "." in src_key else ".mp3"
                    dst_key = build_fhub_auditoria_recording_key(lig.empresa_id, lig.venda_id, ext)
                    total_candidatos += 1
                    if dry_run:
                        self.stdout.write(
                            f"[DRY-RUN] ligacao_id={lig.id} empresa_id={lig.empresa_id} -> {dst_key}"
                        )
                    else:
                        storage.copy_object_key(src_key, dst_key)
                        lig.link_gravacao_onedrive = dst_key
                        lig.save(update_fields=["link_gravacao_onedrive", "atualizado_em"])
                        total_copiados += 1

        modo = "DRY-RUN" if dry_run else "APPLY"
        self.stdout.write(
            self.style.SUCCESS(
                f"[{modo}] Concluído: candidatos={total_candidatos} copiados={total_copiados}"
            )
        )
