"""
Worker dedicado para automações Playwright/PAP (fila PostgreSQL, multitenant).

Uso: python manage.py run_pap_worker
Railway: serviço fhub-pap com PAP_WORKER_MODE=true e tini como PID 1.
"""
from __future__ import annotations

from concurrent.futures import Future, TimeoutError as FuturesTimeoutError
from contextlib import nullcontext
from datetime import timedelta
import logging
import os
import signal
import threading
import time
from typing import Any, Callable, Optional

from django.conf import settings
from django.core.management.base import BaseCommand
from django.utils import timezone

from crm_app.db_resilience import (
    force_close_db_connections,
    is_db_connection_lost,
    retry_on_db_connection_error,
)
from crm_app.pap_job_fila import PapJobFila, recuperar_jobs_pap_travados, reivindicar_proximo_job
from crm_app.pap_worker_warm_session import (
    PapWarmSessionHolder,
    warm_context_enabled,
)
from crm_app.services.pap_job_processor import (
    _notificar_falha_definitiva,
    processar_job,
    resolver_empresa_do_job,
)
from crm_app.services.whatsapp.preflight import checar_config_outbound

logger = logging.getLogger(__name__)

# Após N timeouts seguidos, Playwright pode estar zumbi — aí sim reinicia o processo.
_TIMEOUTS_SEGUIDOS_PARA_RESTART = 3
_PREFIXO_ERRO_TIMEOUT = "Job abandonado: timeout de "


def _timeout_job_segundos(tipo: str) -> int:
    # Cobre 1 MFA (~180s) + trabalho do fluxo sem derrubar o worker.
    defaults = {
        "status_online": 420,
        "consulta_pedido": 420,
        "analise_credito": 480,
        "link_pagamento": 420,
    }
    base = int(getattr(settings, "PAP_JOB_TIMEOUT_SECONDS", 0) or 0)
    if base > 0:
        return base
    return defaults.get(tipo, 420)


class Command(BaseCommand):
    help = "Processa fila de jobs PAP (Playwright) em processo dedicado multitenant."

    def _forcar_saida_zumbi(self, code: int = 1) -> None:
        """Encerra processo imediatamente quando a thread dedicada fica presa em Chromium zumbi."""
        os._exit(code)

    def _liberar_credencial_orfa_apos_restart(self) -> int:
        """No startup após hard-exit por watchdog, libera apenas lock órfão por (empresa_id, funcao)."""
        try:
            from tenants.utils import escopo_global
            from usuarios.models import CredencialRoboPAP

            janela = timezone.now() - timedelta(minutes=15)
            timeouts_recentes = list(
                PapJobFila.objects.filter(
                    status=PapJobFila.STATUS_ERRO,
                    concluido_em__gte=janela,
                    erro__startswith=_PREFIXO_ERRO_TIMEOUT,
                )
                .order_by("-concluido_em")[:50]
            )
            if not timeouts_recentes:
                return 0

            # Agrupa pelo último timeout de cada empresa_id (sem jamais tocar outras empresas).
            ultimo_por_empresa: dict[int, tuple[int, Any]] = {}
            for job_t in timeouts_recentes:
                emp_id = job_t.empresa_id or (job_t.payload or {}).get("empresa_id")
                try:
                    emp_int = int(emp_id) if emp_id is not None else 0
                except (TypeError, ValueError):
                    emp_int = 0
                if emp_int <= 0 or not job_t.concluido_em:
                    continue
                if emp_int not in ultimo_por_empresa:
                    ultimo_por_empresa[emp_int] = (job_t.id, job_t.concluido_em)

            total_liberados = 0
            with escopo_global():
                for emp_int, (job_id, concluido_em) in ultimo_por_empresa.items():
                    liberados = CredencialRoboPAP.objects.filter(
                        empresa_id=emp_int,
                        funcao="WHATSAPP_BOT",
                        em_uso=True,
                        ultimo_uso__lte=concluido_em,
                    ).update(em_uso=False)
                    if liberados:
                        total_liberados += liberados
                        logger.info(
                            "[PAP_WORKER] Startup liberou CredencialRoboPAP órfã "
                            "(emp=%s, funcao=WHATSAPP_BOT, job=%s, count=%s).",
                            emp_int,
                            job_id,
                            liberados,
                        )
            return total_liberados
        except Exception:
            logger.exception("[PAP_WORKER] Falha ao checar credencial órfã no startup")
            return 0

    def handle(self, *args, **options):
        intervalo = float(getattr(settings, "PAP_WORKER_POLL_SECONDS", 2.0))
        self._running = True
        ciclos_sem_job = 0
        timeouts_seguidos = 0
        warm_ativo = warm_context_enabled()
        # Main thread nunca inicializa sync_playwright(); holder isola tudo na thread dedicada.
        warm_holder: Optional[PapWarmSessionHolder] = PapWarmSessionHolder() if warm_ativo else None

        def _shutdown(signum=None, frame=None):
            self.stdout.write(self.style.WARNING(f"[PAP_WORKER] Sinal {signum} — encerrando..."))
            self._running = False

        signal.signal(signal.SIGINT, _shutdown)
        signal.signal(signal.SIGTERM, _shutdown)

        stats = retry_on_db_connection_error(
            recuperar_jobs_pap_travados,
            label="recuperar_jobs_pap_travados_startup",
        )
        self._liberar_credencial_orfa_apos_restart()
        self.stdout.write(self.style.SUCCESS(
            f"[PAP_WORKER] Iniciado (poll={intervalo}s, warm_context={warm_ativo}). "
            f"PAP_WORKER_MODE={getattr(settings, 'PAP_WORKER_MODE', False)} "
            f"recuperacao={stats}"
        ))

        faltando = checar_config_outbound("PAP_WORKER")
        if faltando:
            self.stderr.write(self.style.ERROR(
                f"[PAP_WORKER] Sem credenciais de envio: {', '.join(faltando)}"
            ))

        try:
            while self._running:
                try:
                    force_close_db_connections()

                    if ciclos_sem_job == 0 or ciclos_sem_job % 15 == 0:
                        retry_on_db_connection_error(
                            recuperar_jobs_pap_travados,
                            label="recuperar_jobs_pap_travados",
                        )

                    job = retry_on_db_connection_error(
                        reivindicar_proximo_job,
                        label="reivindicar_proximo_job",
                    )
                    if not job:
                        ciclos_sem_job += 1
                        try:
                            from crm_app.pap_session_renewal import tentar_renovacao_no_idle_worker

                            if tentar_renovacao_no_idle_worker(warm_holder=warm_holder):
                                force_close_db_connections()
                        except Exception:
                            logger.exception("[PAP_WORKER] Falha na renovação preventiva de sessão")
                            force_close_db_connections()
                        time.sleep(intervalo)
                        continue

                    ciclos_sem_job = 0
                    timeout_seg = _timeout_job_segundos(job.tipo)
                    self.stdout.write(
                        f"[PAP_WORKER] Job {job.id} tipo={job.tipo} "
                        f"empresa_id={job.empresa_id} timeout={timeout_seg}s"
                    )
                    travou = self._processar_com_timeout(
                        job,
                        timeout_seg,
                        warm_holder=warm_holder,
                    )
                    if travou:
                        timeouts_seguidos += 1
                        self.stdout.write(self.style.ERROR(
                            f"[PAP_WORKER] Job {job.id} excedeu {timeout_seg}s "
                            f"(timeouts seguidos={timeouts_seguidos})."
                        ))
                        force_close_db_connections()
                        if timeouts_seguidos >= _TIMEOUTS_SEGUIDOS_PARA_RESTART:
                            self.stdout.write(self.style.ERROR(
                                f"[PAP_WORKER] {timeouts_seguidos} timeouts seguidos — "
                                "encerrando worker para limpar Playwright."
                            ))
                            raise SystemExit(1)
                        time.sleep(max(2.0, intervalo))
                        continue

                    timeouts_seguidos = 0
                except SystemExit:
                    raise
                except Exception as exc:
                    if is_db_connection_lost(exc):
                        logger.exception(
                            "[PAP_WORKER] Conexão DB perdida no loop — reconectando e seguindo"
                        )
                        force_close_db_connections()
                        time.sleep(max(2.0, intervalo))
                        continue
                    logger.exception("[PAP_WORKER] Erro inesperado no loop")
                    force_close_db_connections()
                    time.sleep(max(2.0, intervalo))
        finally:
            if warm_holder is not None:
                try:
                    warm_holder.encerrar()
                except Exception:
                    logger.exception("[PAP_WORKER] Falha ao encerrar holder quente no shutdown")

        self.stdout.write(self.style.SUCCESS("[PAP_WORKER] Encerrado."))

    def _liberar_locks_timeout_job(self, job: PapJobFila) -> None:
        """Libera exclusivamente CredencialRoboPAP (WHATSAPP_BOT) no escopo da empresa do job."""
        try:
            from crm_app.pool_bo_pap import limpar_sessoes_expiradas
            from tenants.utils import tenant_context
            from usuarios.models import CredencialRoboPAP

            force_close_db_connections()
            empresa_job = resolver_empresa_do_job(job)
            emp_id = getattr(empresa_job, "pk", None) or getattr(job, "empresa_id", None)
            ctx = tenant_context(empresa_job) if empresa_job is not None else nullcontext()
            with ctx:
                qs = CredencialRoboPAP.objects.filter(
                    funcao="WHATSAPP_BOT",
                    em_uso=True,
                )
                if emp_id:
                    qs = qs.filter(empresa_id=int(emp_id))
                liberados_robo = qs.update(em_uso=False)
                if liberados_robo:
                    logger.info(
                        "[PAP_WORKER] CredencialRoboPAP (WHATSAPP_BOT) liberada após timeout "
                        "do job %s (emp=%s, count=%s)",
                        job.id,
                        emp_id,
                        liberados_robo,
                    )
                limpar_sessoes_expiradas(empresa_id=emp_id)
        except Exception:
            logger.exception(
                "[PAP_WORKER] Falha ao liberar CredencialRoboPAP após timeout do job %s",
                job.id,
            )

    def _tratar_timeout_job(
        self,
        job: PapJobFila,
        timeout_seg: int,
        *,
        liberar_credencial: bool = True,
    ) -> None:
        """Marca job como erro, notifica o usuário (no tenant da empresa) e libera lock só se seguro."""
        from tenants.utils import tenant_context

        try:
            def _marcar_timeout() -> None:
                force_close_db_connections()
                PapJobFila.objects.filter(
                    pk=job.id,
                    status=PapJobFila.STATUS_PROCESSANDO,
                ).update(
                    status=PapJobFila.STATUS_ERRO,
                    concluido_em=timezone.now(),
                    erro=(
                        f"{_PREFIXO_ERRO_TIMEOUT}{timeout_seg}s no worker PAP "
                        f"(tipo={job.tipo})."
                    )[:4000],
                )

            retry_on_db_connection_error(
                _marcar_timeout,
                label=f"pap_job_{job.id}_timeout",
            )
        except Exception:
            logger.exception("[PAP_WORKER] Falha ao marcar timeout do job %s", job.id)

        empresa_job = resolver_empresa_do_job(job)
        try:
            with (tenant_context(empresa_job) if empresa_job is not None else nullcontext()):
                _notificar_falha_definitiva(job)
        except Exception:
            logger.exception(
                "[PAP_WORKER] Falha ao notificar timeout do job %s",
                job.id,
            )

        if liberar_credencial:
            self._liberar_locks_timeout_job(job)

    def _processar_com_timeout(
        self,
        job: PapJobFila,
        timeout_seg: int,
        *,
        warm_holder: Optional[PapWarmSessionHolder] = None,
    ) -> bool:
        """Executa job isolando Playwright na thread dedicada do holder quente com watchdog sem corrida."""
        if warm_holder is not None and warm_context_enabled():
            grace_seg = float(
                getattr(settings, "PAP_WORKER_WATCHDOG_HARD_EXIT_SECONDS", 30.0)
            )
            min_timer = float(
                getattr(settings, "PAP_WORKER_MIN_WATCHDOG_SECONDS", 30.0)
            )
            exec_timeout = max(min_timer, float(timeout_seg))
            fut_ref: list[Optional[Future]] = [None]

            def _executar_na_thread_dedicada(fn: Callable[[], None]) -> None:
                fut = warm_holder.submeter(fn)
                fut_ref[0] = fut
                fut.result(timeout=exec_timeout)

            try:
                processar_job(job, handler_executor=_executar_na_thread_dedicada)
                return False
            except FuturesTimeoutError:
                logger.error(
                    "[PAP_WORKER] Timeout do job %s (emp=%s) após %ss — "
                    "aguardando encerramento do Chromium antes de liberar credencial.",
                    job.id,
                    job.empresa_id,
                    timeout_seg,
                )
                # 1) Marca erro + notifica usuário SEM liberar CredencialRoboPAP.em_uso ainda!
                self._tratar_timeout_job(job, timeout_seg, liberar_credencial=False)

                fut = fut_ref[0]
                zumbi = False
                if fut is not None and not fut.done():
                    try:
                        fut.result(timeout=max(0.0, grace_seg))
                    except FuturesTimeoutError:
                        zumbi = True
                    except Exception:
                        pass

                if zumbi:
                    logger.critical(
                        "[PAP_WORKER] Thread dedicada do job %s ainda bloqueada %.1fs após timeout — "
                        "forçando os._exit(1) para encerrar Chromium zumbi.",
                        job.id,
                        grace_seg,
                    )
                    self._forcar_saida_zumbi(1)
                    return True

                # 2) Recicla o contexto da empresa do job na thread dedicada;
                # 3) SÓ DEPOIS libera CredencialRoboPAP.em_uso=False.
                empresa_job = resolver_empresa_do_job(job)
                emp_id = getattr(empresa_job, "pk", None) or getattr(job, "empresa_id", None)
                try:
                    warm_holder.reciclar(
                        empresa_id=emp_id,
                        motivo="timeout_watchdog",
                        salvar_antes=False,
                    )
                except Exception:
                    logger.exception(
                        "[PAP_WORKER] Falha ao reciclar holder após timeout do job %s",
                        job.id,
                    )
                self._liberar_locks_timeout_job(job)
                return True
            except Exception as exc:
                logger.exception(
                    "[PAP_WORKER] Exceção no job %s (modo warm): %s", job.id, exc
                )
                return False

        # Fallback cold-start (PAP_WORKER_WARM_CONTEXT_ENABLED=False)
        resultado: dict = {"done": False, "exc": None}

        def _runner() -> None:
            try:
                processar_job(job)
            except Exception as exc:
                resultado["exc"] = exc
                logger.exception("[PAP_WORKER] Exceção no job %s: %s", job.id, exc)
            finally:
                resultado["done"] = True

        t = threading.Thread(target=_runner, name=f"pap-job-{job.id}", daemon=True)
        t.start()
        t.join(timeout=max(30, timeout_seg))

        if resultado["done"]:
            return False

        self._tratar_timeout_job(job, timeout_seg, liberar_credencial=True)
        return True
