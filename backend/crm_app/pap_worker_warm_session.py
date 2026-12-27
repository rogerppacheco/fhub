"""Holder multitenant de BrowserContext quente em OS thread dedicada para o fhub-pap.

Isola 100% do Playwright Sync API (`sync_playwright`, Chromium, BrowserContext,
Page) em **1 única OS thread dedicada persistente** (`pap-warm-playwright`),
mantendo a *main thread* do `run_pap_worker.py` livre de event loop `asyncio`
(eliminando `SynchronousOnlyOperation` sem recorrer a `DJANGO_ALLOW_ASYNC_UNSAFE`).

Garantias multitenant e de recursos:
- Chave LRU estrita por `(empresa_id, matricula)` — nunca compartilha sessão ou
  contexto entre empresas distintas, mesmo que usem a mesma matrícula.
- Cap LRU configurável (`PAP_WORKER_WARM_MAX_CONTEXTS`, default `4`): ao atingir
  o teto, despeja o contexto menos recentemente usado salvando antes o
  `storage_state` válido (`has_pap_auth=True`) em disco e Redis.
- Ponte ORM `executar_orm_em_thread_limpa`: captura `tenant_context` / `escopo_global`
  da thread chamadora, reabre explicitamente na thread limpa `pap-orm-bridge`
  (zero fallback silencioso para Matriz!) e chama `connections.close_all()` no `finally`.
- Propagação de `tenant_context` na fila da thread dedicada (`submeter`).
- Reload automático quando `redis.updated_at > last_loaded_updated_at + 1s`.
- Reciclagem preventiva por `max_jobs=100` / `max_age=360m` com log de RSS.
- Shutdown limpo (`SIGTERM`/`SIGINT`): flush de todos os contextos válidos do LRU.
"""

from __future__ import annotations

import asyncio
from collections import OrderedDict
from concurrent.futures import Future
from contextlib import nullcontext
from dataclasses import dataclass
import logging
import queue
import threading
import time
from typing import Any, Callable, Optional, Tuple, TypeVar

from django.conf import settings

from crm_app import pap_session_store

logger = logging.getLogger(__name__)

_DEFAULT_MAX_JOBS = 100
_DEFAULT_MAX_AGE_MIN = 360.0
_DEFAULT_MAX_WARM_CONTEXTS = 4
_FRESHNESS_MARGIN_SECONDS = 1.0
_DEFAULT_ORM_BRIDGE_TIMEOUT_SECONDS = 60.0
_DEFAULT_SHUTDOWN_TIMEOUT_SECONDS = 30.0

_STOP_SENTINEL = object()
_T = TypeVar("_T")

_thread_local = threading.local()

WarmKey = Tuple[int, str]


@dataclass
class _WarmEntry:
    empresa_id: int
    matricula: str
    automacao: Any
    last_loaded_updated_at: float = 0.0
    jobs_atendidos: int = 0
    browser_criado_em: float = 0.0
    precisa_reciclar: bool = False


def warm_context_enabled() -> bool:
    return bool(getattr(settings, "PAP_WORKER_WARM_CONTEXT_ENABLED", True))


def max_warm_contexts() -> int:
    try:
        val = int(
            getattr(settings, "PAP_WORKER_WARM_MAX_CONTEXTS", _DEFAULT_MAX_WARM_CONTEXTS)
            or _DEFAULT_MAX_WARM_CONTEXTS
        )
        return max(1, val)
    except (TypeError, ValueError):
        return _DEFAULT_MAX_WARM_CONTEXTS


def max_jobs_per_browser() -> int:
    try:
        val = int(
            getattr(settings, "PAP_WORKER_MAX_JOBS_PER_BROWSER", _DEFAULT_MAX_JOBS)
            or _DEFAULT_MAX_JOBS
        )
        return max(1, val)
    except (TypeError, ValueError):
        return _DEFAULT_MAX_JOBS


def max_browser_age_seconds() -> float:
    try:
        minutos = float(
            getattr(settings, "PAP_WORKER_MAX_BROWSER_AGE_MIN", _DEFAULT_MAX_AGE_MIN)
            or _DEFAULT_MAX_AGE_MIN
        )
        return max(60.0, minutos * 60.0)
    except (TypeError, ValueError):
        return _DEFAULT_MAX_AGE_MIN * 60.0


def _ler_rss_mb() -> Optional[float]:
    """Lê RSS aproximado do processo atual em MB (Linux /proc ou resource; seguro em Windows)."""
    try:
        with open("/proc/self/status", encoding="utf-8") as fh:
            for linha in fh:
                if linha.startswith("VmRSS:"):
                    partes = linha.split()
                    if len(partes) >= 2:
                        return round(int(partes[1]) / 1024.0, 1)
    except OSError:
        pass
    try:
        import resource  # type: ignore[import-not-found]

        rss_kb = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        return round(float(rss_kb) / 1024.0, 1)
    except Exception:
        return None


def _tem_event_loop_ativo() -> bool:
    """Retorna True se a OS thread atual possui um event loop asyncio em execução."""
    try:
        asyncio.get_running_loop()
        return True
    except RuntimeError:
        return False


def _capturar_contexto_tenant():
    """Captura (tenant, escopo_global_ativo) da thread chamadora."""
    from tenants.utils import em_escopo_global, get_current_tenant

    return get_current_tenant(), em_escopo_global()


def _entrar_contexto_tenant(tenant, escopo_global_ativo: bool):
    """Retorna context manager que restaura exatamente o contexto capturado."""
    from tenants.utils import escopo_global, tenant_context

    if tenant is not None:
        return tenant_context(tenant)
    if escopo_global_ativo:
        return escopo_global()
    return nullcontext()


def executar_orm_em_thread_limpa(
    fn: Callable[..., _T],
    *args: Any,
    timeout_seconds: float = _DEFAULT_ORM_BRIDGE_TIMEOUT_SECONDS,
    **kwargs: Any,
) -> _T:
    """Ponte síncrona multitenant para executar Django ORM fora de um event loop asyncio.

    - Sem event loop asyncio ativo: executa `fn(*args, **kwargs)` diretamente.
    - Com event loop ativo: captura o `tenant_context` (ou `escopo_global`) da
      thread chamadora, reabre explicitamente em uma thread limpa `pap-orm-bridge`
      (evitando fallback silencioso para Matriz via `threading.local`) e chama
      `connections.close_all()` antes e no `finally` (seguro com `DB_CONN_MAX_AGE > 0`).
    """
    if not _tem_event_loop_ativo():
        return fn(*args, **kwargs)

    import contextvars

    tenant_capturado, escopo_global_capturado = _capturar_contexto_tenant()
    contexto = contextvars.copy_context()
    resultado: list[Any] = [None]
    erro: list[Optional[BaseException]] = [None]

    def _alvo() -> None:
        from django.db import connections
        from tenants.utils import limpar_contexto

        def _rodar() -> None:
            connections.close_all()
            with _entrar_contexto_tenant(tenant_capturado, escopo_global_capturado):
                resultado[0] = fn(*args, **kwargs)

        try:
            contexto.run(_rodar)
        except BaseException as exc:  # noqa: BLE001 - repassado à thread chamadora
            erro[0] = exc
        finally:
            try:
                limpar_contexto()
            except Exception:
                pass
            try:
                connections.close_all()
            except Exception:
                pass

    t = threading.Thread(target=_alvo, name="pap-orm-bridge", daemon=True)
    t.start()
    t.join(timeout=timeout_seconds)
    if erro[0] is not None:
        raise erro[0]
    if t.is_alive():
        raise TimeoutError(
            f"executar_orm_em_thread_limpa expirou após {timeout_seconds}s"
        )
    return resultado[0]


def ativar_holder_thread_atual(holder: Optional["PapWarmSessionHolder"]) -> None:
    """Associa (ou limpa) o holder quente na thread atual do worker."""
    _thread_local.warm_holder = holder


def obter_holder_thread_atual() -> Optional["PapWarmSessionHolder"]:
    """Retorna o holder quente ativo na OS thread atual, se habilitado."""
    holder = getattr(_thread_local, "warm_holder", None)
    if holder is None:
        return None
    if not warm_context_enabled():
        return None
    if holder.owner_thread_id != threading.get_ident():
        logger.warning(
            "[PAP WARM] Uso cross-thread bloqueado (owner=%s atual=%s) — fallback cold-start.",
            holder.owner_thread_id,
            threading.get_ident(),
        )
        return None
    return holder


def _erro_indica_browser_morto(exc: Optional[BaseException]) -> bool:
    if exc is None:
        return False
    msg = f"{type(exc).__name__}: {exc}".lower()
    sinais = (
        "targetclosederror",
        "target closed",
        "page closed",
        "browser has been closed",
        "context has been closed",
        "connection closed",
        "playwright already stopped",
        "cannot switch to a different thread",
    )
    return any(s in msg for s in sinais)


def _normalizar_chave(empresa_id: int, matricula: str) -> WarmKey:
    emp = pap_session_store._validar_empresa_id(empresa_id)
    mat = pap_session_store._normalizar_matricula(matricula)
    if not mat:
        raise ValueError("matricula obrigatória para chave do holder PAP.")
    return (emp, mat)


class PapWarmSessionHolder:
    """Mantém até `PAP_WORKER_WARM_MAX_CONTEXTS` contextos PAP quentes (LRU) em 1 OS thread dedicada.

    A *main thread* nunca inicializa `sync_playwright()` — todas as operações
    Playwright (criação, reuso, eviction LRU, renovação 45 min, reciclagem e
    shutdown) são serializadas na fila da thread dedicada `pap-warm-playwright`.
    """

    def __init__(
        self,
        *,
        automation_factory: Optional[Callable[..., Any]] = None,
        clock: Callable[[], float] = time.monotonic,
        max_contexts: Optional[int] = None,
    ) -> None:
        self._automation_factory = automation_factory
        self._clock = clock
        self._max_contexts_override = max_contexts

        self._entries: "OrderedDict[WarmKey, _WarmEntry]" = OrderedDict()
        self._ultima_chave: Optional[WarmKey] = None

        self._cmd_queue: "queue.Queue[Any]" = queue.Queue()
        self._state_lock = threading.Lock()
        self._encerrado = False
        self._ready_event = threading.Event()
        self._worker_thread_id: int = 0
        self._worker_thread = threading.Thread(
            target=self._loop_thread_dedicada,
            name="pap-warm-playwright",
            daemon=True,
        )
        self._worker_thread.start()
        self._ready_event.wait(timeout=5.0)

    @property
    def worker_thread_id(self) -> int:
        return self._worker_thread_id

    @property
    def owner_thread_id(self) -> int:
        return self._worker_thread_id

    def _cap_lru(self) -> int:
        if self._max_contexts_override is not None:
            return max(1, int(self._max_contexts_override))
        return max_warm_contexts()

    def chaves_ativas(self) -> list[WarmKey]:
        return list(self._entries.keys())

    def _loop_thread_dedicada(self) -> None:
        from tenants.utils import limpar_contexto

        self._worker_thread_id = threading.get_ident()
        ativar_holder_thread_atual(self)
        self._ready_event.set()
        try:
            while True:
                item = self._cmd_queue.get()
                if item is None:
                    break
                cmd, args, kwargs, fut, tenant_cap, escopo_cap = item
                if cmd is _STOP_SENTINEL:
                    try:
                        self._reciclar_todas_interno(motivo="shutdown", salvar_antes=True)
                    except BaseException as exc:  # noqa: BLE001
                        if not fut.done():
                            fut.set_exception(exc)
                    else:
                        if not fut.done():
                            fut.set_result(None)
                    break
                try:
                    with _entrar_contexto_tenant(tenant_cap, escopo_cap):
                        res = cmd(*args, **kwargs)
                except BaseException as exc:  # noqa: BLE001
                    if not fut.done():
                        fut.set_exception(exc)
                else:
                    if not fut.done():
                        fut.set_result(res)
                finally:
                    try:
                        limpar_contexto()
                    except Exception:
                        pass
        finally:
            ativar_holder_thread_atual(None)

    def _garantir_mesma_thread(self) -> None:
        atual = threading.get_ident()
        if atual != self._worker_thread_id:
            raise RuntimeError(
                f"PapWarmSessionHolder só pode executar Playwright na OS thread dedicada "
                f"(owner={self._worker_thread_id}, atual={atual})."
            )

    def submeter(
        self,
        fn: Callable[..., _T],
        *args: Any,
        **kwargs: Any,
    ) -> Future:
        """Enfileira `fn(*args, **kwargs)` na thread dedicada propagando o tenant_context atual."""
        tenant_cap, escopo_cap = _capturar_contexto_tenant()
        with self._state_lock:
            if self._encerrado or not self._worker_thread.is_alive():
                raise RuntimeError(
                    "Thread dedicada do PapWarmSessionHolder já foi encerrada."
                )
            fut: Future = Future()
            self._cmd_queue.put((fn, args, kwargs, fut, tenant_cap, escopo_cap))
            return fut

    def executar_na_thread(
        self,
        fn: Callable[..., _T],
        *args: Any,
        timeout: Optional[float] = None,
        **kwargs: Any,
    ) -> _T:
        if threading.get_ident() == self._worker_thread_id:
            return fn(*args, **kwargs)
        fut = self.submeter(fn, *args, **kwargs)
        return fut.result(timeout=timeout)

    def _criar_automacao(self, **kwargs: Any) -> Any:
        if self._automation_factory is not None:
            return self._automation_factory(**kwargs)
        from crm_app.services_pap_nio import PAPNioAutomation

        return PAPNioAutomation(**kwargs)

    def _browser_vivo(self, entry: _WarmEntry) -> bool:
        auto = entry.automacao
        if auto is None or not getattr(auto, "sessao_iniciada", False):
            return False
        ctx = getattr(auto, "context", None)
        page = getattr(auto, "page", None)
        browser = getattr(auto, "browser", None)
        if ctx is None or page is None or browser is None:
            return False
        try:
            if hasattr(browser, "is_connected") and not browser.is_connected():
                return False
            if hasattr(page, "is_closed") and page.is_closed():
                return False
            _ = page.url
            return True
        except Exception as exc:
            logger.warning(
                "[PAP WARM] Contexto/browser indisponível para emp=%s %s (%s) — será reciclado.",
                entry.empresa_id,
                entry.matricula,
                type(exc).__name__,
            )
            return False

    def _atingiu_limite_reciclagem(self, entry: _WarmEntry) -> Optional[str]:
        if entry.automacao is None:
            return None
        max_jobs = max_jobs_per_browser()
        if entry.jobs_atendidos >= max_jobs:
            return f"max_jobs ({entry.jobs_atendidos}/{max_jobs})"
        max_age = max_browser_age_seconds()
        if entry.browser_criado_em > 0 and (self._clock() - entry.browser_criado_em) >= max_age:
            idade_min = (self._clock() - entry.browser_criado_em) / 60.0
            return f"max_age ({idade_min:.1f}m/{max_age / 60.0:.0f}m)"
        return None

    def _redis_mais_novo_que_entry(self, entry: _WarmEntry) -> bool:
        meta = pap_session_store.obter_metadados_sessao_cache(
            entry.empresa_id,
            entry.matricula,
        )
        if not meta:
            return False
        redis_ts = float(meta.get("updated_at") or 0.0)
        has_auth = bool(meta.get("has_pap_auth"))
        if not has_auth or redis_ts <= 0:
            return False
        return redis_ts > (entry.last_loaded_updated_at + _FRESHNESS_MARGIN_SECONDS)

    def _fechar_abas_extras(self, entry: _WarmEntry) -> None:
        auto = entry.automacao
        if auto is None:
            return
        ctx = getattr(auto, "context", None)
        main_page = getattr(auto, "page", None)
        if ctx is None:
            return
        try:
            pages = list(getattr(ctx, "pages", None) or [])
        except Exception:
            return
        if not pages:
            return
        if main_page is None or main_page not in pages:
            main_page = pages[0]
            auto.page = main_page
        for p in pages:
            if p is main_page:
                continue
            try:
                if not (hasattr(p, "is_closed") and p.is_closed()):
                    p.close()
            except Exception:
                pass

    def _persistir_estado_se_autenticado(self, entry: _WarmEntry) -> float:
        auto = entry.automacao
        if auto is None:
            return entry.last_loaded_updated_at
        try:
            if getattr(auto, "context", None) and auto._sessao_pap_autenticada():
                auto._persistir_storage_state()
                meta = pap_session_store.obter_metadados_sessao_cache(
                    entry.empresa_id,
                    entry.matricula,
                )
                if meta and float(meta.get("updated_at") or 0.0) > 0:
                    entry.last_loaded_updated_at = float(meta["updated_at"])
                else:
                    entry.last_loaded_updated_at = time.time()
        except Exception as exc:
            logger.warning(
                "[PAP WARM] Falha ao persistir storage_state (emp=%s %s): %s",
                entry.empresa_id,
                entry.matricula,
                type(exc).__name__,
            )
        return entry.last_loaded_updated_at

    def _reciclar_chave_interno(
        self,
        chave: WarmKey,
        *,
        motivo: str = "manual",
        salvar_antes: bool = True,
    ) -> None:
        self._garantir_mesma_thread()
        entry = self._entries.pop(chave, None)
        if entry is None:
            return
        rss_mb = _ler_rss_mb()
        logger.info(
            "[PAP WARM] Reciclando browser (motivo=%s, emp=%s, matricula=%s, jobs=%d, lru_restantes=%d, rss_mb=%s).",
            motivo,
            entry.empresa_id,
            entry.matricula,
            entry.jobs_atendidos,
            len(self._entries),
            rss_mb if rss_mb is not None else "n/a",
        )
        if salvar_antes:
            self._persistir_estado_se_autenticado(entry)
        try:
            if entry.automacao is not None:
                entry.automacao._fechar_sessao(fazer_logout=False)
        except Exception as exc:
            logger.warning(
                "[PAP WARM] Erro ao fechar sessão durante reciclagem (emp=%s %s): %s",
                entry.empresa_id,
                entry.matricula,
                type(exc).__name__,
            )

    def _reciclar_todas_interno(
        self,
        *,
        motivo: str = "manual",
        salvar_antes: bool = True,
        empresa_id: Optional[int] = None,
    ) -> None:
        self._garantir_mesma_thread()
        chaves = list(self._entries.keys())
        for chave in chaves:
            if empresa_id is not None and chave[0] != int(empresa_id):
                continue
            self._reciclar_chave_interno(chave, motivo=motivo, salvar_antes=salvar_antes)

    def reciclar(
        self,
        *,
        empresa_id: Optional[int] = None,
        matricula: Optional[str] = None,
        motivo: str = "manual",
        salvar_antes: bool = True,
    ) -> None:
        """Recicla uma chave específica `(empresa_id, matricula)`, toda a empresa ou todo o LRU."""
        if empresa_id is not None and matricula:
            chave = _normalizar_chave(empresa_id, matricula)
            self.executar_na_thread(
                self._reciclar_chave_interno,
                chave,
                motivo=motivo,
                salvar_antes=salvar_antes,
            )
            return
        self.executar_na_thread(
            self._reciclar_todas_interno,
            motivo=motivo,
            salvar_antes=salvar_antes,
            empresa_id=empresa_id,
        )

    def encerrar(self, *, timeout: float = _DEFAULT_SHUTDOWN_TIMEOUT_SECONDS) -> None:
        """Shutdown limpo (SIGTERM/SIGINT): flush de storage_state de todo o LRU e encerra a thread."""
        if threading.get_ident() == self._worker_thread_id:
            self._reciclar_todas_interno(motivo="shutdown", salvar_antes=True)
            with self._state_lock:
                self._encerrado = True
            return

        fut: Optional[Future] = None
        with self._state_lock:
            if self._encerrado:
                return
            self._encerrado = True
            if self._worker_thread.is_alive():
                fut = Future()
                self._cmd_queue.put((_STOP_SENTINEL, (), {}, fut, None, False))

        if fut is not None:
            try:
                fut.result(timeout=timeout)
            except Exception as exc:
                logger.warning(
                    "[PAP WARM] Encerramento da thread dedicada não concluiu em %.1fs (%s).",
                    timeout,
                    type(exc).__name__,
                )
        if self._worker_thread.is_alive():
            self._worker_thread.join(timeout=min(5.0, timeout))

    def _atualizar_config_por_job(
        self,
        auto: Any,
        *,
        vendedor_nome: str,
        capture_screenshots: bool,
        optimize_for_credit: bool,
        telefone_aviso_mfa: str,
        url_pos_login: Optional[str],
    ) -> None:
        auto.vendedor_nome = vendedor_nome
        auto.capture_screenshots = capture_screenshots
        auto.optimize_for_credit = optimize_for_credit
        auto.telefone_aviso_mfa = (telefone_aviso_mfa or "").strip()
        if url_pos_login is not None:
            auto.url_pos_login = url_pos_login
        if hasattr(auto, "erros") and isinstance(auto.erros, list):
            auto.erros = []
        if hasattr(auto, "captured_global_xhrs") and isinstance(
            auto.captured_global_xhrs, list
        ):
            auto.captured_global_xhrs = []

    def _evictar_lru_se_cheio(self) -> None:
        cap = self._cap_lru()
        while len(self._entries) >= cap:
            chave_lru = next(iter(self._entries))
            self._reciclar_chave_interno(
                chave_lru,
                motivo="lru_eviction",
                salvar_antes=True,
            )

    def _obter_ou_iniciar_interno(
        self,
        *,
        empresa_id: int,
        matricula_pap: str,
        senha_pap: str,
        vendedor_nome: str = "",
        headless: bool = True,
        capture_screenshots: bool = False,
        optimize_for_credit: bool = False,
        telefone_aviso_mfa: str = "",
        url_pos_login: Optional[str] = None,
    ) -> Tuple[Optional[Any], bool, str]:
        self._garantir_mesma_thread()
        chave = _normalizar_chave(empresa_id, matricula_pap)
        emp, mat = chave

        entry = self._entries.get(chave)
        if entry is not None:
            if entry.precisa_reciclar:
                self._reciclar_chave_interno(chave, motivo="erro_anterior", salvar_antes=False)
                entry = None
            else:
                motivo_limite = self._atingiu_limite_reciclagem(entry)
                if motivo_limite:
                    self._reciclar_chave_interno(chave, motivo=motivo_limite, salvar_antes=True)
                    entry = None
                elif self._redis_mais_novo_que_entry(entry):
                    self._reciclar_chave_interno(
                        chave,
                        motivo="redis_updated_at_mais_novo",
                        salvar_antes=False,
                    )
                    entry = None
                elif not self._browser_vivo(entry):
                    self._reciclar_chave_interno(chave, motivo="browser_morto", salvar_antes=False)
                    entry = None

        # Caminho quente: BrowserContext já vivo e autenticado no LRU para (empresa_id, matricula)
        if entry is not None and getattr(entry.automacao, "logado", False):
            self._entries.move_to_end(chave)
            self._ultima_chave = chave
            self._atualizar_config_por_job(
                entry.automacao,
                vendedor_nome=vendedor_nome,
                capture_screenshots=capture_screenshots,
                optimize_for_credit=optimize_for_credit,
                telefone_aviso_mfa=telefone_aviso_mfa,
                url_pos_login=url_pos_login,
            )
            self._fechar_abas_extras(entry)
            try:
                ok_ativo, msg_ativo = entry.automacao.garantir_sessao_ativa(url_pos_login)
                if ok_ativo:
                    logger.info(
                        "[PAP WARM] Reusando BrowserContext quente (emp=%s, matricula=%s, jobs=%d, lru=%d/%d).",
                        emp,
                        mat,
                        entry.jobs_atendidos,
                        len(self._entries),
                        self._cap_lru(),
                    )
                    return entry.automacao, True, msg_ativo or "Sessão quente ativa."
                logger.warning(
                    "[PAP WARM] Sessão quente não validou (emp=%s %s: %s) — reciclando.",
                    emp,
                    mat,
                    (msg_ativo or "")[:120],
                )
            except Exception as exc:
                logger.warning(
                    "[PAP WARM] Erro ao validar sessão quente (emp=%s %s: %s) — reciclando.",
                    emp,
                    mat,
                    type(exc).__name__,
                )
            self._reciclar_chave_interno(chave, motivo="falha_validacao_quente", salvar_antes=False)

        # Caminho inicial ou pós-reciclagem: respeita cap LRU salvando o despejado antes de abrir novo
        self._evictar_lru_se_cheio()
        _caminho, _origem, ts_carregado = pap_session_store.preparar_sessao_com_metadados(emp, mat)
        auto = self._criar_automacao(
            matricula_pap=matricula_pap,
            senha_pap=senha_pap,
            vendedor_nome=vendedor_nome,
            headless=headless,
            capture_screenshots=capture_screenshots,
            optimize_for_credit=optimize_for_credit,
            telefone_aviso_mfa=telefone_aviso_mfa,
            url_pos_login=url_pos_login,
            empresa_id=emp,
        )
        sucesso, msg = auto.iniciar_sessao()
        if not sucesso:
            try:
                auto._fechar_sessao(fazer_logout=False)
            except Exception:
                pass
            return None, False, msg or "Falha ao iniciar sessão PAP."

        meta_pos = pap_session_store.obter_metadados_sessao_cache(emp, mat)
        meta_ts = float(meta_pos.get("updated_at") or 0.0) if meta_pos else 0.0
        nova_entry = _WarmEntry(
            empresa_id=emp,
            matricula=mat,
            automacao=auto,
            last_loaded_updated_at=max(ts_carregado, meta_ts) or time.time(),
            jobs_atendidos=0,
            browser_criado_em=self._clock(),
            precisa_reciclar=False,
        )
        self._entries[chave] = nova_entry
        self._entries.move_to_end(chave)
        self._ultima_chave = chave
        logger.info(
            "[PAP WARM] BrowserContext quente inicializado (emp=%s, matricula=%s, lru=%d/%d, rss_mb=%s).",
            emp,
            mat,
            len(self._entries),
            self._cap_lru(),
            _ler_rss_mb() or "n/a",
        )
        return auto, True, msg or "Sessão iniciada com sucesso!"

    def obter_ou_iniciar(
        self,
        *,
        empresa_id: int,
        matricula_pap: str,
        senha_pap: str,
        vendedor_nome: str = "",
        headless: bool = True,
        capture_screenshots: bool = False,
        optimize_for_credit: bool = False,
        telefone_aviso_mfa: str = "",
        url_pos_login: Optional[str] = None,
    ) -> Tuple[Optional[Any], bool, str]:
        return self.executar_na_thread(
            self._obter_ou_iniciar_interno,
            empresa_id=empresa_id,
            matricula_pap=matricula_pap,
            senha_pap=senha_pap,
            vendedor_nome=vendedor_nome,
            headless=headless,
            capture_screenshots=capture_screenshots,
            optimize_for_credit=optimize_for_credit,
            telefone_aviso_mfa=telefone_aviso_mfa,
            url_pos_login=url_pos_login,
        )

    def _finalizar_job_interno(
        self,
        *,
        empresa_id: Optional[int] = None,
        matricula_pap: str = "",
        sucesso: bool = True,
        exc: Optional[BaseException] = None,
    ) -> None:
        self._garantir_mesma_thread()
        chave: Optional[WarmKey] = None
        if empresa_id is not None and matricula_pap:
            chave = _normalizar_chave(empresa_id, matricula_pap)
        elif self._ultima_chave is not None:
            chave = self._ultima_chave
        if chave is None:
            return
        entry = self._entries.get(chave)
        if entry is None:
            return

        if _erro_indica_browser_morto(exc) or not self._browser_vivo(entry):
            entry.precisa_reciclar = True
            self._reciclar_chave_interno(chave, motivo="crash_durante_job", salvar_antes=False)
            return

        self._fechar_abas_extras(entry)
        self._persistir_estado_se_autenticado(entry)
        entry.jobs_atendidos += 1
        self._entries.move_to_end(chave)

        motivo_limite = self._atingiu_limite_reciclagem(entry)
        if motivo_limite:
            self._reciclar_chave_interno(chave, motivo=motivo_limite, salvar_antes=True)

    def finalizar_job(
        self,
        *,
        empresa_id: Optional[int] = None,
        matricula_pap: str = "",
        sucesso: bool = True,
        exc: Optional[BaseException] = None,
    ) -> None:
        self.executar_na_thread(
            self._finalizar_job_interno,
            empresa_id=empresa_id,
            matricula_pap=matricula_pap,
            sucesso=sucesso,
            exc=exc,
        )

    def _renovar_sessao_interno(
        self,
        bo: Any,
        *,
        telefone_aviso: str = "",
    ) -> Tuple[bool, str]:
        self._garantir_mesma_thread()
        from crm_app.services_pap_nio import PAP_CONSULTA_OS_URL

        emp_id = getattr(bo, "empresa_id", None)
        matricula = (getattr(bo, "matricula", "") or "").strip()
        senha = (getattr(bo, "senha", "") or "").strip()
        if not emp_id or not matricula or not senha:
            return False, "credencial incompleta ou sem empresa_id"

        auto, ok, msg = self._obter_ou_iniciar_interno(
            empresa_id=int(emp_id),
            matricula_pap=matricula,
            senha_pap=senha,
            vendedor_nome=f"Renew-{matricula}",
            headless=getattr(settings, "PAP_HEADLESS", True),
            capture_screenshots=False,
            optimize_for_credit=False,
            telefone_aviso_mfa=telefone_aviso,
            url_pos_login=PAP_CONSULTA_OS_URL,
        )
        if not ok or auto is None:
            return False, msg or "falha na renovação"

        chave = _normalizar_chave(int(emp_id), matricula)
        entry = self._entries.get(chave)
        if entry is not None:
            self._fechar_abas_extras(entry)
            self._persistir_estado_se_autenticado(entry)
        return True, msg or "ok"

    def renovar_sessao(self, bo: Any, *, telefone_aviso: str = "") -> Tuple[bool, str]:
        """Keep-alive preventivo na mesma OS thread dedicada (reaproveita LRU, sem 2º Chromium)."""
        return self.executar_na_thread(
            self._renovar_sessao_interno,
            bo,
            telefone_aviso=telefone_aviso,
        )


def _resolver_empresa_id_chamada(empresa_id: Optional[int]) -> Optional[int]:
    if empresa_id is not None:
        return pap_session_store._validar_empresa_id(empresa_id)
    try:
        from tenants.utils import get_current_tenant

        tenant_atual = get_current_tenant()
        if tenant_atual is not None and getattr(tenant_atual, "pk", None):
            return int(tenant_atual.pk)
    except Exception:
        pass
    return None


def adquirir_automacao_pap(
    *,
    matricula_pap: str,
    senha_pap: str,
    empresa_id: Optional[int] = None,
    vendedor_nome: str = "",
    headless: bool = True,
    capture_screenshots: bool = False,
    optimize_for_credit: bool = False,
    telefone_aviso_mfa: str = "",
    url_pos_login: Optional[str] = None,
) -> Tuple[Optional[Any], bool, bool, str]:
    """Ponto único para handlers do worker: usa holder quente multitenant ou cai em cold-start.

    Retorna `(automacao, gerenciada_pelo_holder, sucesso_sessao, msg_sessao)`.
    """
    emp_id = _resolver_empresa_id_chamada(empresa_id)
    holder = obter_holder_thread_atual()
    if holder is not None and emp_id is not None:
        try:
            auto, ok, msg = holder.obter_ou_iniciar(
                empresa_id=emp_id,
                matricula_pap=matricula_pap,
                senha_pap=senha_pap,
                vendedor_nome=vendedor_nome,
                headless=headless,
                capture_screenshots=capture_screenshots,
                optimize_for_credit=optimize_for_credit,
                telefone_aviso_mfa=telefone_aviso_mfa,
                url_pos_login=url_pos_login,
            )
            return auto, True, ok, msg
        except Exception as exc:
            logger.warning(
                "[PAP WARM] Falha inesperada no holder quente emp=%s (%s) — fallback cold-start.",
                emp_id,
                type(exc).__name__,
            )
            try:
                holder.reciclar(
                    empresa_id=emp_id,
                    matricula=matricula_pap,
                    motivo="fallback_cold_start",
                    salvar_antes=False,
                )
            except Exception:
                pass

    from crm_app.services_pap_nio import PAPNioAutomation

    kwargs: dict[str, Any] = {
        "matricula_pap": matricula_pap,
        "senha_pap": senha_pap,
        "vendedor_nome": vendedor_nome,
        "headless": headless,
        "capture_screenshots": capture_screenshots,
        "optimize_for_credit": optimize_for_credit,
        "telefone_aviso_mfa": telefone_aviso_mfa,
        "empresa_id": emp_id,
    }
    if url_pos_login is not None:
        kwargs["url_pos_login"] = url_pos_login
    auto = PAPNioAutomation(**kwargs)
    ok, msg = auto.iniciar_sessao()
    if not ok:
        try:
            auto._fechar_sessao()
        except Exception:
            pass
    return auto, False, ok, msg


def liberar_automacao_pap(
    automacao: Optional[Any],
    *,
    gerenciada_pelo_holder: bool,
    empresa_id: Optional[int] = None,
    matricula_pap: str = "",
    sucesso: bool = True,
    exc: Optional[BaseException] = None,
) -> None:
    """Finaliza uso da automação: mantém viva no LRU quente ou fecha no cold-start."""
    if gerenciada_pelo_holder:
        holder = obter_holder_thread_atual()
        if holder is not None:
            emp_id = empresa_id if empresa_id is not None else getattr(automacao, "empresa_id", None)
            mat = matricula_pap or getattr(automacao, "matricula_pap", "")
            holder.finalizar_job(
                empresa_id=emp_id,
                matricula_pap=mat,
                sucesso=sucesso,
                exc=exc,
            )
            return
    if automacao is not None:
        try:
            automacao._fechar_sessao()
        except Exception:
            pass
