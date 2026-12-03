"""Match noturno CRM ↔ Nio (janela 22h–7h).

Uso:
  python manage.py match_faturas_nio_noturno
  python manage.py match_faturas_nio_noturno --limite 20 --forcar
"""
from __future__ import annotations

from typing import Any

from django.conf import settings
from django.core.management.base import BaseCommand

from crm_app.services.nio_match_service import processar_lote_match_noturno


class Command(BaseCommand):
    help = "Casa faturas abertas com a Nio (PIX/barras/valor) só quando o match é único."

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--limite",
            type=int,
            default=0,
            help="Contratos neste lote (0 = settings MATCH_NIO_LOTE, padrão 120)",
        )
        parser.add_argument(
            "--forcar",
            action="store_true",
            help="Ignora a janela 22h–7h (útil para teste)",
        )
        parser.add_argument(
            "--empresa",
            type=str,
            default="",
            help="Slug da empresa (opcional; sem valor percorre todas ativas)",
        )

    def handle(self, *args: Any, **options: Any) -> None:
        from tenants.utils import empresas_ativas_para_job, tenant_context

        limite = int(options.get("limite") or 0)
        if limite <= 0:
            limite = int(getattr(settings, "MATCH_NIO_LOTE", 30) or 30)
        forcar = bool(options.get("forcar"))
        empresa_slug = (options.get("empresa") or "").strip() or None

        for empresa in empresas_ativas_para_job(empresa_slug=empresa_slug):
            with tenant_context(empresa):
                data = processar_lote_match_noturno(limite=limite, forcar=forcar)
                if data.get("pulado"):
                    self.stdout.write(
                        self.style.WARNING(
                            f"[{empresa.slug}] Pulado: {data.get('motivo')}"
                        )
                    )
                    continue
                resumo = data.get("resumo") or {}
                self.stdout.write(
                    self.style.SUCCESS(
                        f"[{empresa.slug}] historico={data.get('historico_id')} "
                        f"processados={data.get('processados')} restam={data.get('restam')} "
                        f"match={resumo.get('match', 0)} ambíguo={resumo.get('ambiguo', 0)} "
                        f"sem_match={resumo.get('sem_match', 0)}"
                    )
                )
