"""Relatório completo de envios WhatsApp #194 e #247.

  python manage.py enviar_relatorio_envios_whatsapp
  python manage.py enviar_relatorio_envios_whatsapp --dias 7 --forcar
  python manage.py enviar_relatorio_envios_whatsapp --inicio 2026-11-01 --fim 2026-11-26 --csv out.csv
  python manage.py enviar_relatorio_envios_whatsapp --somente-preview
"""
from __future__ import annotations

from datetime import date, timedelta
from pathlib import Path

from django.core.management.base import BaseCommand
from django.utils import timezone


class Command(BaseCommand):
    help = "Envia/gera relatório de envios WhatsApp dos canais #194 e #247."

    def add_arguments(self, parser):
        parser.add_argument("--dias", type=int, default=1, help="Quantidade de dias até ontem (padrão 1 = só ontem).")
        parser.add_argument("--inicio", type=str, default="", help="Data inicial YYYY-MM-DD.")
        parser.add_argument("--fim", type=str, default="", help="Data final YYYY-MM-DD.")
        parser.add_argument("--forcar", action="store_true")
        parser.add_argument("--somente-preview", action="store_true")
        parser.add_argument("--csv", type=str, default="", help="Salva CSV local neste caminho.")

    def handle(self, *args, **options):
        from crm_app.services.relatorio_envios_whatsapp_service import (
            coletar_envios,
            enviar_relatorio,
            montar_csv,
            montar_texto,
        )
        from crm_app.services.relatorio_historico_pap_service import emails_diretoria_admin

        hoje = timezone.localdate()
        if options["inicio"] or options["fim"]:
            fim = date.fromisoformat(options["fim"]) if options["fim"] else hoje - timedelta(days=1)
            ini = date.fromisoformat(options["inicio"]) if options["inicio"] else fim
        else:
            dias = max(1, int(options["dias"] or 1))
            fim = hoje - timedelta(days=1)
            ini = fim - timedelta(days=dias - 1)

        rel = coletar_envios(data_inicio=ini, data_fim=fim)
        self.stdout.write(montar_texto(rel))
        self.stdout.write(
            f"\n194: {rel['resumo_194']} | 247: {rel['resumo_247']} | linhas={len(rel['linhas'])}"
        )

        if options["csv"]:
            path = Path(options["csv"])
            path.write_bytes(montar_csv(rel))
            self.stdout.write(self.style.SUCCESS(f"CSV salvo em {path.resolve()}"))

        if options["somente_preview"]:
            self.stdout.write(f"Destinatários: {emails_diretoria_admin()}")
            return

        result = enviar_relatorio(
            data_inicio=ini,
            data_fim=fim,
            forcar=bool(options["forcar"]),
        )
        if result.get("ok"):
            if result.get("pulado"):
                self.stdout.write(self.style.WARNING(f"Pulado: {result.get('motivo')}"))
            else:
                self.stdout.write(self.style.SUCCESS(
                    f"E-mail enviado para {result.get('destinatarios')} "
                    f"(linhas={result.get('linhas')})"
                ))
        else:
            self.stdout.write(self.style.ERROR(result.get("erro") or str(result)))
