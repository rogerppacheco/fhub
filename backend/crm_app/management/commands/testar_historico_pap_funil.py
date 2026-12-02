"""
Teste VISÍVEL / acompanhável da busca do Histórico PAP (Interesse/Venda).

Usa o login aberto do pool (Governança → autorizar histórico PAP), dispara a
mesma rotina de produção e imprime no terminal: período, login, status,
encontrados, novos, ignorados, erros e detalhes do relatorio_json.

Uso:
  python manage.py testar_historico_pap_funil
  python manage.py testar_historico_pap_funil --dias 2 --tipos INTERESSE,VENDA
  python manage.py testar_historico_pap_funil --aguardar 900
"""
from __future__ import annotations

import json
import time

from django.core.management.base import BaseCommand
from django.utils import timezone


class Command(BaseCommand):
    help = "Dispara busca Histórico PAP com o login livre do pool e acompanha o resultado no terminal."

    def add_arguments(self, parser):
        parser.add_argument(
            "--dias",
            type=int,
            default=2,
            help="Dias para trás a partir de hoje (padrão 2; máx. 15 → hoje-15).",
        )
        parser.add_argument(
            "--tipos",
            type=str,
            default="INTERESSE,VENDA",
            help='Tipos separados por vírgula (padrão "INTERESSE,VENDA").',
        )
        parser.add_argument(
            "--aguardar",
            type=int,
            default=1200,
            help="Segundos máximos aguardando a busca terminar (padrão 1200).",
        )
        parser.add_argument(
            "--somente-pool",
            action="store_true",
            help="Só mostra o pool de logins, sem disparar busca.",
        )
        parser.add_argument(
            "--login-fresco",
            action="store_true",
            help="Apaga a sessão salva (pap_sessions) e força novo login Microsoft.",
        )

    def handle(self, *args, **options):
        from datetime import timedelta

        from crm_app.historico_pap import MAX_DIAS_BUSCA, tipos_solicitados
        from crm_app.historico_pap_service import (
            busca_em_andamento,
            criar_e_iniciar_busca,
            obter_pausa_rotina_automatica,
            serializar_busca,
        )
        from crm_app.models import HistoricoPapBusca
        from crm_app.pool_historico_pap import resumo_pool

        self.stdout.write(self.style.NOTICE("=== Teste Histórico PAP (login do pool) ==="))
        pool = resumo_pool()
        self.stdout.write(f"Pool: {json.dumps(pool, ensure_ascii=False)}")
        pausa = obter_pausa_rotina_automatica()
        if pausa:
            self.stdout.write(self.style.ERROR(
                f"Rotina PAUSADA: login={pausa.get('login_pap')} | {pausa.get('motivo')}"
            ))
        if options["somente_pool"]:
            return

        if options.get("login_fresco"):
            import glob
            import os

            from django.conf import settings

            pasta = getattr(settings, "BASE_DIR", ".") 
            padrao = os.path.join(str(pasta), "pap_sessions", "pap_session_*.json")
            removidos = 0
            for path in glob.glob(padrao):
                try:
                    os.remove(path)
                    removidos += 1
                    self.stdout.write(f"Sessão removida: {path}")
                except OSError as exc:
                    self.stdout.write(self.style.WARNING(f"Não removeu {path}: {exc}"))
            self.stdout.write(self.style.WARNING(
                f"Login fresco: {removidos} arquivo(s) de sessão apagado(s)."
            ))
        else:
            self.stdout.write(
                "Reutilizando sessão salva em pap_sessions/ (use --login-fresco só se precisar)."
            )

        andamento = busca_em_andamento()
        if andamento:
            self.stdout.write(self.style.WARNING(
                f"Já há busca #{andamento.pk} em andamento ({andamento.status}). "
                "Acompanhe essa ou aguarde terminar."
            ))
            self._acompanhar(andamento.pk, int(options["aguardar"]))
            return

        tipos = tipos_solicitados(
            [p.strip() for p in str(options["tipos"] or "").split(",") if p.strip()]
        ) or ["INTERESSE", "VENDA"]
        # Nio: (fim-início).days <= 15 → --dias 15 = hoje-15 (ex.: 11/11→26/11).
        dias = max(1, min(int(options["dias"] or 2), MAX_DIAS_BUSCA))
        fim = timezone.localdate()
        inicio = fim - timedelta(days=dias)

        self.stdout.write(
            f"Disparando {', '.join(tipos)} de {inicio:%d/%m/%Y} a {fim:%d/%m/%Y} "
            f"(diff={dias} dias; Nio máx. {MAX_DIAS_BUSCA})…"
        )
        busca_id, err = criar_e_iniciar_busca(
            None,
            data_inicio=inicio,
            data_fim=fim,
            pdv="",
            tipos=tipos,
            origem_automatica=False,
        )
        if err:
            self.stdout.write(self.style.ERROR(f"Não iniciou: {err}"))
            return

        busca = HistoricoPapBusca.objects.select_related("login_pap").get(pk=busca_id)
        self.stdout.write(self.style.SUCCESS(
            f"Busca #{busca_id} iniciada | login PAP: "
            f"{getattr(busca.login_pap, 'username', None) or '—'}"
        ))
        self._acompanhar(busca_id, int(options["aguardar"]))

    def _acompanhar(self, busca_id: int, timeout_s: int) -> None:
        from crm_app.historico_pap_service import serializar_busca
        from crm_app.models import HistoricoPapBusca

        t0 = time.time()
        ultimo = ""
        while True:
            busca = (
                HistoricoPapBusca.objects.select_related("login_pap")
                .filter(pk=busca_id)
                .first()
            )
            if not busca:
                self.stdout.write(self.style.ERROR(f"Busca #{busca_id} sumiu."))
                return
            em_andamento = busca.status in (
                HistoricoPapBusca.STATUS_PENDENTE,
                HistoricoPapBusca.STATUS_EM_ANDAMENTO,
            )
            snap = serializar_busca(busca, em_andamento=em_andamento)
            linha = (
                f"[{timezone.localtime().strftime('%H:%M:%S')}] "
                f"status={snap['status']} login={snap['login_pap']} "
                f"lidos={snap['encontrados']} novos={snap['novos']} "
                f"ignorados={snap['ignorados']} por_tipo={snap['por_tipo']} "
                f"msg={(snap['mensagem'] or '')[:120]}"
            )
            if linha != ultimo:
                self.stdout.write(linha)
                ultimo = linha

            if not em_andamento:
                self.stdout.write("")
                self.stdout.write(self.style.NOTICE("=== Resultado final ==="))
                self.stdout.write(json.dumps(snap, ensure_ascii=False, indent=2, default=str))
                rj = busca.relatorio_json or {}
                if rj:
                    self.stdout.write("relatorio_json:")
                    self.stdout.write(json.dumps(rj, ensure_ascii=False, indent=2, default=str)[:4000])
                if busca.status == HistoricoPapBusca.STATUS_CONCLUIDO:
                    self.stdout.write(self.style.SUCCESS(
                        f"OK — +{busca.novos} novos | {busca.encontrados} lidos | "
                        f"{busca.ignorados} já existiam"
                    ))
                else:
                    self.stdout.write(self.style.ERROR(
                        f"Finalizou com status={busca.status}: {busca.mensagem}"
                    ))
                return

            if time.time() - t0 > timeout_s:
                self.stdout.write(self.style.WARNING(
                    f"Timeout ({timeout_s}s). Busca #{busca_id} ainda {busca.status}."
                ))
                return
            time.sleep(5)
