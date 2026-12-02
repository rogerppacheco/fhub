"""Arquiva gravações de auditoria no Cloudflare R2 até esgotar pendências."""
from __future__ import annotations

from django.core.management.base import BaseCommand

from crm_app.services.auditoria_gravacao_sync_service import (
    queryset_ligacoes_pendentes_r2,
    sincronizar_todas_gravacoes_r2,
)


class Command(BaseCommand):
    help = (
        "Sincroniza gravações de auditoria para o Cloudflare R2 "
        "(Sonax, provedor e migração OneDrive). Repete em lotes até esgotar."
    )

    def add_arguments(self, parser) -> None:
        parser.add_argument(
            "--lote",
            type=int,
            default=50,
            help="Quantidade de ligações por lote (padrão: 50).",
        )
        parser.add_argument(
            "--max-lotes",
            type=int,
            default=None,
            help="Limite de lotes por execução (padrão: sem limite, até esgotar).",
        )
        parser.add_argument(
            "--pausa",
            type=float,
            default=0.3,
            help="Pausa em segundos entre cada ligação (padrão: 0.3).",
        )
        parser.add_argument(
            "--empresa",
            type=str,
            default="",
            help="Slug da empresa (opcional). Sem isto, processa cada empresa ativa.",
        )

    def handle(self, *args, **options) -> None:
        from tenants.utils import empresas_ativas_para_job, tenant_context

        lote = max(1, int(options["lote"]))
        max_lotes = options["max_lotes"]
        pausa = max(0.0, float(options["pausa"]))
        empresa_slug = (options.get("empresa") or "").strip() or None

        empresas = empresas_ativas_para_job(empresa_slug=empresa_slug)
        pendentes_inicio = 0
        for empresa in empresas:
            with tenant_context(empresa):
                pendentes_inicio += queryset_ligacoes_pendentes_r2().count()
        self.stdout.write(f"Pendências no início: {pendentes_inicio} ({len(empresas)} empresa(s))")

        if pendentes_inicio == 0:
            self.stdout.write(self.style.SUCCESS("Nenhuma gravação pendente para o R2."))
            return

        totais = sincronizar_todas_gravacoes_r2(
            lote=lote,
            max_lotes=max_lotes,
            pausa_segundos=pausa,
            empresa_slug=empresa_slug,
        )

        self.stdout.write(
            f"Lotes: {totais['lotes']} | "
            f"Processadas: {totais['processadas']} | "
            f"OK: {totais.get('ok', 0)} | "
            f"Skip: {totais.get('skip', 0)} | "
            f"Erro: {totais.get('erro', 0)} | "
            f"Erros únicos (indisponíveis): {totais.get('erros_unicos_sessao', 0)} | "
            f"Restantes: {totais['restantes']}"
        )

        if totais["restantes"] == 0:
            self.stdout.write(self.style.SUCCESS("Todas as gravações pendentes foram sincronizadas."))
        else:
            self.stdout.write(
                self.style.WARNING(
                    f"Ainda restam {totais['restantes']} ligações sem R2 "
                    "(gravação indisponível no provedor ou link expirado)."
                )
            )
