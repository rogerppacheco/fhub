"""Envia o relatório matinal do Histórico PAP para Diretoria/Admin.

  python manage.py enviar_relatorio_historico_pap
  python manage.py enviar_relatorio_historico_pap --forcar
  python manage.py enviar_relatorio_historico_pap --somente-preview
"""
from __future__ import annotations

from django.core.management.base import BaseCommand
from django.utils import timezone


class Command(BaseCommand):
    help = "Envia e-mail do Histórico PAP (buscas do dia) para Diretoria e Admin."

    def add_arguments(self, parser):
        parser.add_argument("--forcar", action="store_true", help="Reenvia mesmo se já foi enviado hoje.")
        parser.add_argument(
            "--somente-preview",
            action="store_true",
            help="Só imprime o texto no terminal, sem enviar e-mail.",
        )
        parser.add_argument(
            "--data",
            type=str,
            default="",
            help="Data YYYY-MM-DD (padrão: hoje).",
        )

    def handle(self, *args, **options):
        from datetime import date

        from crm_app.services.relatorio_historico_pap_service import (
            coletar_buscas_dia,
            emails_diretoria_admin,
            enviar_relatorio,
            montar_texto,
        )

        data_ref = None
        if options["data"]:
            data_ref = date.fromisoformat(options["data"])

        if options["somente_preview"]:
            rel = coletar_buscas_dia(data_ref)
            self.stdout.write(montar_texto(rel))
            self.stdout.write(f"\nDestinatários: {emails_diretoria_admin()}")
            return

        result = enviar_relatorio(data_ref=data_ref, forcar=bool(options["forcar"]))
        if result.get("ok"):
            if result.get("pulado"):
                self.stdout.write(self.style.WARNING(f"Pulado: {result.get('motivo')}"))
            else:
                self.stdout.write(self.style.SUCCESS(
                    f"Enviado para {result.get('destinatarios')} | totais={result.get('totais')}"
                ))
        else:
            self.stdout.write(self.style.ERROR(result.get("erro") or str(result)))
