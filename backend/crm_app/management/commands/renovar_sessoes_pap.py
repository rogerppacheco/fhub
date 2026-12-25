"""
Renova sessões Playwright dos robôs BO (health-check + MFA se a Microsoft pedir).

Uso:
  python manage.py renovar_sessoes_pap
  python manage.py renovar_sessoes_pap --max 2 --force
  python manage.py renovar_sessoes_pap --empresa-id 3 --force
"""
from __future__ import annotations

from django.core.management.base import BaseCommand


class Command(BaseCommand):
    help = "Renova preventivamente as sessões PAP dos robôs BO livres (multitenant)."

    def add_arguments(self, parser):
        parser.add_argument(
            "--max",
            type=int,
            default=0,
            help="Máximo de robôs neste ciclo (0 = todos os candidatos).",
        )
        parser.add_argument(
            "--force",
            action="store_true",
            help="Ignora a marca de renovação recente e PAP_SESSION_RENEW_ENABLED.",
        )
        parser.add_argument(
            "--empresa-id",
            type=int,
            default=None,
            help="Restringe a renovação a um empresa_id específico.",
        )

    def handle(self, *args, **options):
        from crm_app import pap_session_renewal as renew

        forcar = bool(options.get("force"))
        empresa_id = options.get("empresa_id")
        if not renew.renew_enabled() and not forcar:
            self.stderr.write(
                self.style.WARNING(
                    "PAP_SESSION_RENEW_ENABLED=false — use --force para rodar mesmo assim."
                )
            )
            return

        max_bos = int(options.get("max") or 0)
        candidatos = renew.listar_bos_candidatos(empresa_id=empresa_id)
        if max_bos <= 0:
            max_bos = max(1, len(candidatos))

        self.stdout.write(
            f"[PAP RENEW] Candidatos livres={len(candidatos)} max={max_bos} "
            f"empresa_id={empresa_id or 'todas'}"
        )
        resumo = renew.renovar_sessoes_pap_pendentes(
            max_bos=max_bos,
            force=forcar,
            empresa_id=empresa_id,
        )
        self.stdout.write(
            self.style.SUCCESS(
                f"[PAP RENEW] tentados={resumo['tentados']} ok={resumo['ok']} "
                f"falha={resumo['falha']} pulados={resumo['pulados']}"
            )
        )
        for item in resumo.get("detalhes") or []:
            marca = "OK" if item.get("ok") else "FALHA"
            self.stdout.write(
                f"  [{marca}] emp={item.get('empresa_id')} {item.get('matricula')}: {item.get('mensagem')}"
            )
