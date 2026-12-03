"""Rotina: busca Histórico PAP (Funil) — Interesse e Venda.

Uso:
  python manage.py buscar_historico_pap_funil
  python manage.py buscar_historico_pap_funil --dias 14
  python manage.py buscar_historico_pap_funil --empresa acme
  python manage.py buscar_historico_pap_funil --dias 15 --tipos INTERESSE,VENDA
"""
from __future__ import annotations

from datetime import timedelta

from django.core.management.base import BaseCommand
from django.utils import timezone

from crm_app.historico_pap import MAX_DIAS_BUSCA, MAX_DIAS_RETROATIVOS_INTERESSE, tipos_solicitados


# Rotina diária (06:00): janela máxima do PAP = hoje - 15 (ex.: 11/11→26/11).
DIAS_ROTINA_PADRAO = MAX_DIAS_BUSCA
TIPOS_ROTINA_PADRAO = ("INTERESSE", "VENDA")


class Command(BaseCommand):
    help = (
        "Dispara busca do Histórico PAP no Funil (Interesse/Venda) para o período recente. "
        "Percorre cada empresa ativa com tenant_context (ou --empresa)."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            "--dias",
            type=int,
            default=DIAS_ROTINA_PADRAO,
            help=f"Dias para trás a partir de hoje (padrão {DIAS_ROTINA_PADRAO}; início = hoje - N).",
        )
        parser.add_argument(
            "--tipos",
            type=str,
            default=",".join(TIPOS_ROTINA_PADRAO),
            help='Tipos separados por vírgula (padrão "INTERESSE,VENDA").',
        )
        parser.add_argument(
            "--empresa",
            type=str,
            default="",
            help="Slug da empresa (opcional). Sem isto, processa cada empresa ativa.",
        )

    def handle(self, *args, **options):
        from crm_app.historico_pap_service import (
            busca_em_andamento,
            criar_e_iniciar_busca,
            obter_pausa_rotina_automatica,
        )
        from tenants.utils import empresas_ativas_para_job, tenant_context

        tipos = tipos_solicitados(
            [p.strip() for p in str(options["tipos"] or "").split(",") if p.strip()]
        )
        if not tipos:
            tipos = list(TIPOS_ROTINA_PADRAO)

        dias = max(1, min(int(options["dias"] or DIAS_ROTINA_PADRAO), MAX_DIAS_BUSCA))
        if "INTERESSE" in tipos:
            dias = min(dias, MAX_DIAS_RETROATIVOS_INTERESSE)

        fim = timezone.localdate()
        inicio = fim - timedelta(days=dias)

        empresa_slug = (options.get("empresa") or "").strip() or None
        empresas = empresas_ativas_para_job(empresa_slug=empresa_slug)
        if not empresas:
            self.stdout.write(self.style.ERROR("Nenhuma empresa ativa para processar."))
            return

        for empresa in empresas:
            with tenant_context(empresa):
                pausa = obter_pausa_rotina_automatica()
                if pausa:
                    self.stdout.write(self.style.WARNING(
                        f"[{empresa.slug}] Rotina PAUSADA após falha de login. "
                        f"Login: {pausa.get('login_pap') or '—'} | "
                        f"Motivo: {pausa.get('motivo') or '—'}"
                    ))
                    continue

                andamento = busca_em_andamento()
                if andamento:
                    self.stdout.write(self.style.WARNING(
                        f"[{empresa.slug}] Já há busca #{andamento.pk} em andamento "
                        f"({andamento.status}: {andamento.mensagem or '—'}). Pulando."
                    ))
                    continue

                self.stdout.write(
                    f"[{empresa.slug}] Buscando {', '.join(tipos)} de "
                    f"{inicio:%d/%m/%Y} a {fim:%d/%m/%Y} ({dias} dias)…"
                )
                busca_id, err = criar_e_iniciar_busca(
                    None,
                    data_inicio=inicio,
                    data_fim=fim,
                    pdv="",
                    tipos=tipos,
                    origem_automatica=True,
                )
                if err:
                    self.stdout.write(self.style.ERROR(f"[{empresa.slug}] {err}"))
                    continue
                self.stdout.write(
                    self.style.SUCCESS(f"[{empresa.slug}] Busca #{busca_id} iniciada.")
                )
