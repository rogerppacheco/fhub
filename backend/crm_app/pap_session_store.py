"""Persistência multitenant de sessões PAP entre disco e cache compartilhado (Redis).

Cada tenant (`empresa_id`) possui isolamento completo:
- Disco: `<PAP_SESSIONS_DIR>/emp_<empresa_id>/pap_session_<MATRICULA>.json`
- Redis: `pap_session_state:emp_<empresa_id>:<MATRICULA>`
         `pap_session_renewed_at:emp_<empresa_id>:<MATRICULA>`

Nenhuma função deste módulo faz fallback silencioso para a Empresa Matriz:
`empresa_id` é sempre obrigatório e deve ser inteiro positivo.
"""

from __future__ import annotations

import concurrent.futures
import json
import logging
import os
import shutil
import threading
import time
from typing import Any, Callable, Dict, Iterable, List, Optional, Tuple, TypeVar

from django.conf import settings
from django.core.cache import cache
from django.core.exceptions import SynchronousOnlyOperation
from django.db import connections

logger = logging.getLogger(__name__)

_T = TypeVar("_T")

_CACHE_PREFIX = "pap_session_state:"
_RENEWED_PREFIX = "pap_session_renewed_at:"
# Cookie Microsoft costuma durar dias/semanas; 14 dias cobre MFA raro.
_CACHE_TTL_DEFAULT = 60 * 60 * 24 * 14
_RENEWED_TTL_DEFAULT = 60 * 60 * 24 * 7
_PAP_AUTH_DOMAIN = "pap.niointernet.com.br"
_FRESHNESS_MARGIN_SECONDS = 1.0


def _validar_empresa_id(empresa_id: Any) -> int:
    """Valida e normaliza empresa_id. Rejeita None, bool, strings inválidas ou <= 0."""
    if isinstance(empresa_id, bool) or empresa_id is None:
        raise ValueError("empresa_id é obrigatório para o store de sessão PAP (sem fallback para Matriz).")
    try:
        emp_int = int(empresa_id)
    except (TypeError, ValueError) as exc:
        raise ValueError(f"empresa_id inválido para sessão PAP: {empresa_id!r}") from exc
    if emp_int <= 0:
        raise ValueError(f"empresa_id deve ser positivo: {emp_int}")
    return emp_int


def _normalizar_matricula(matricula: str) -> str:
    bruto = (matricula or "").strip().upper()
    # Sanitiza contra path traversal acidental preservando alfanuméricos/hífen/underline
    return "".join(ch for ch in bruto if ch.isalnum() or ch in ("_", "-", "."))


def _ttl_cache() -> int:
    try:
        return int(getattr(settings, "PAP_SESSIONS_CACHE_TTL", _CACHE_TTL_DEFAULT) or _CACHE_TTL_DEFAULT)
    except (TypeError, ValueError):
        return _CACHE_TTL_DEFAULT


def diretorio_principal() -> str:
    return str(
        getattr(settings, "PAP_SESSIONS_DIR", None)
        or os.path.join(settings.BASE_DIR, "pap_sessions")
    )


def diretorios_fallback() -> List[str]:
    """Paths extras (PAP_SESSIONS_FALLBACK_DIRS, separados por vírgula ou ';')."""
    bruto = str(getattr(settings, "PAP_SESSIONS_FALLBACK_DIRS", "") or "").strip()
    if not bruto:
        return []
    saida: List[str] = []
    for parte in bruto.replace(";", ",").split(","):
        caminho = parte.strip()
        if caminho and caminho not in saida and caminho != diretorio_principal():
            saida.append(caminho)
    return saida


def todos_diretorios() -> List[str]:
    dirs = [diretorio_principal()]
    for extra in diretorios_fallback():
        if extra not in dirs:
            dirs.append(extra)
    return dirs


def subdiretorio_empresa(empresa_id: int, pasta_base: Optional[str] = None) -> str:
    emp = _validar_empresa_id(empresa_id)
    return os.path.join(pasta_base or diretorio_principal(), f"emp_{emp}")


def nome_arquivo_sessao(matricula: str) -> str:
    tt = _normalizar_matricula(matricula)
    return f"pap_session_{tt}.json"


def caminho_sessao(empresa_id: int, matricula: str, pasta: Optional[str] = None) -> str:
    emp = _validar_empresa_id(empresa_id)
    return os.path.join(subdiretorio_empresa(emp, pasta), nome_arquivo_sessao(matricula))


def chave_cache_estado(empresa_id: int, matricula: str) -> str:
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    return f"{_CACHE_PREFIX}emp_{emp}:{tt}"


def chave_cache_renovacao(empresa_id: int, matricula: str) -> str:
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    return f"{_RENEWED_PREFIX}emp_{emp}:{tt}"


def _storage_tem_auth_pap(state: Optional[dict]) -> bool:
    """True se o storage_state contiver cookies ou localStorage de pap.niointernet.com.br."""
    if not isinstance(state, dict):
        return False

    for cookie in state.get("cookies") or []:
        if not isinstance(cookie, dict):
            continue
        dominio = str(cookie.get("domain") or "").lower()
        valor = str(cookie.get("value") or "")
        if _PAP_AUTH_DOMAIN in dominio and valor:
            return True

    for origem in state.get("origins") or []:
        if not isinstance(origem, dict):
            continue
        origin_url = str(origem.get("origin") or "").lower()
        if _PAP_AUTH_DOMAIN not in origin_url:
            continue
        local_storage = origem.get("localStorage") or []
        if isinstance(local_storage, list) and len(local_storage) > 0:
            return True

    return False


storage_tem_auth_pap = _storage_tem_auth_pap


def garantir_diretorios(empresa_id: Optional[int] = None) -> None:
    if empresa_id is not None:
        emp = _validar_empresa_id(empresa_id)
        alvos = [subdiretorio_empresa(emp, pasta) for pasta in todos_diretorios()]
    else:
        alvos = todos_diretorios()
    for pasta in alvos:
        try:
            os.makedirs(pasta, exist_ok=True)
        except OSError as exc:
            logger.warning("[PAP] Não criou pasta de sessão %s: %s", pasta, type(exc).__name__)


def _ler_json(caminho: str) -> Optional[dict]:
    if not caminho or not os.path.isfile(caminho):
        return None
    try:
        with open(caminho, encoding="utf-8") as arquivo:
            dados = json.load(arquivo)
        return dados if isinstance(dados, dict) else None
    except (OSError, ValueError, TypeError):
        return None


def _gravar_json(caminho: str, dados: dict, *, mtime: Optional[float] = None) -> bool:
    pasta = os.path.dirname(caminho)
    temporario = f"{caminho}.{os.getpid()}.{threading.get_ident()}.tmp"
    try:
        os.makedirs(pasta, exist_ok=True)
        with open(temporario, "w", encoding="utf-8") as arquivo:
            json.dump(dados, arquivo)
        os.replace(temporario, caminho)
        if mtime and mtime > 0:
            try:
                os.utime(caminho, (mtime, mtime))
            except OSError:
                pass
        return True
    except OSError as exc:
        try:
            if os.path.exists(temporario):
                os.remove(temporario)
        except OSError:
            pass
        logger.warning(
            "[PAP] Falha ao gravar sessão em %s: %s",
            caminho,
            type(exc).__name__,
        )
        return False


def _cache_em_thread_sync(fn: Callable[[], _T]) -> _T:
    """DatabaseCache/ORM não pode rodar no contexto async do Playwright.

    Em SynchronousOnlyOperation, executa em thread dedicada fechando conexões no finally.
    """

    def _runner_em_thread() -> _T:
        connections.close_all()
        try:
            return fn()
        finally:
            connections.close_all()

    try:
        return fn()
    except SynchronousOnlyOperation:
        with concurrent.futures.ThreadPoolExecutor(
            max_workers=1, thread_name_prefix="pap-store-cache"
        ) as pool:
            return pool.submit(_runner_em_thread).result(timeout=20)


def _normalizar_envelope_cache(bruto: Any) -> Optional[Dict[str, Any]]:
    """Converte payload do cache (envelope novo ou dict legado) em formato padronizado."""
    if isinstance(bruto, str) and bruto.strip():
        try:
            bruto = json.loads(bruto)
        except ValueError:
            return None
    if not isinstance(bruto, dict):
        return None

    # Formato novo: {"updated_at": float, "has_pap_auth": bool, "state": {...}}
    if isinstance(bruto.get("state"), dict) and "updated_at" in bruto:
        state = bruto["state"]
        try:
            updated_at = float(bruto.get("updated_at") or 0.0)
        except (TypeError, ValueError):
            updated_at = 0.0
        has_auth = (
            bool(bruto.get("has_pap_auth"))
            if "has_pap_auth" in bruto
            else _storage_tem_auth_pap(state)
        )
        return {
            "updated_at": updated_at,
            "has_pap_auth": has_auth,
            "state": state,
        }

    # Formato legado: dict puro de storage_state (sem chave "state").
    if "cookies" in bruto or "origins" in bruto:
        return {
            "updated_at": 0.0,
            "has_pap_auth": _storage_tem_auth_pap(bruto),
            "state": bruto,
        }

    return None


def _ler_envelope_cache(empresa_id: int, matricula: str) -> Optional[Dict[str, Any]]:
    chave = chave_cache_estado(empresa_id, matricula)

    def _get():
        return cache.get(chave)

    try:
        bruto = _cache_em_thread_sync(_get)
    except Exception as exc:
        logger.warning("[PAP] Cache de sessão indisponível na leitura: %s", type(exc).__name__)
        return None
    return _normalizar_envelope_cache(bruto)


def obter_metadados_sessao_cache(empresa_id: int, matricula: str) -> Optional[Dict[str, Any]]:
    """Retorna apenas metadados (`updated_at`, `has_pap_auth`) sem expor cookies."""
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    if not tt:
        return None
    env = _ler_envelope_cache(emp, tt)
    if not env:
        return None
    return {
        "updated_at": float(env.get("updated_at") or 0.0),
        "has_pap_auth": bool(env.get("has_pap_auth")),
    }


def obter_ultima_renovacao_ts(empresa_id: int, matricula: str) -> float:
    """Retorna timestamp epoch da última renovação registrada no cache (0.0 se ausente)."""
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    if not tt:
        return 0.0
    chave = chave_cache_renovacao(emp, tt)
    try:
        bruto = _cache_em_thread_sync(lambda: cache.get(chave))
        return float(bruto or 0.0)
    except Exception:
        return 0.0


def registrar_renovacao_ts(
    empresa_id: int,
    matricula: str,
    ts: Optional[float] = None,
) -> bool:
    """Registra timestamp da última renovação da sessão no cache compartilhado."""
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    if not tt:
        return False
    chave = chave_cache_renovacao(emp, tt)
    valor = float(ts if ts is not None else time.time())
    try:
        return bool(_cache_em_thread_sync(lambda: (cache.set(chave, valor, timeout=_RENEWED_TTL_DEFAULT), True)[1]))
    except Exception as exc:
        logger.warning("[PAP] Falha ao gravar timestamp de renovação: %s", type(exc).__name__)
        return False


def _gravar_cache(
    empresa_id: int,
    matricula: str,
    dados: dict,
    *,
    updated_at: Optional[float] = None,
) -> bool:
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    chave = chave_cache_estado(emp, tt)
    ttl = _ttl_cache()
    has_pap_auth = _storage_tem_auth_pap(dados)

    # Proteção anti-degradação: nunca sobrescrever sessão PAP íntegra no Redis com estado sem auth PAP.
    if not has_pap_auth:
        existente = _ler_envelope_cache(emp, tt)
        if existente and existente.get("has_pap_auth"):
            logger.warning(
                "[PAP] Gravação degradada (sem auth PAP) bloqueada no cache para emp=%s %s — mantendo sessão saudável.",
                emp,
                tt,
            )
            return False

    ts = float(updated_at if updated_at is not None else time.time())
    envelope = {
        "updated_at": ts,
        "has_pap_auth": has_pap_auth,
        "state": dados,
    }

    def _set():
        cache.set(chave, envelope, timeout=ttl)
        return True

    try:
        return bool(_cache_em_thread_sync(_set))
    except Exception as exc:
        logger.warning("[PAP] Cache de sessão indisponível na gravação: %s", type(exc).__name__)
        return False


def _apagar_cache(empresa_id: int, matricula: str) -> None:
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    chave_estado = chave_cache_estado(emp, tt)
    chave_ren = chave_cache_renovacao(emp, tt)

    def _delete():
        cache.delete(chave_estado)
        cache.delete(chave_ren)
        return None

    try:
        _cache_em_thread_sync(_delete)
    except Exception as exc:
        logger.warning("[PAP] Falha ao limpar cache de sessão: %s", type(exc).__name__)


def _deve_preferir_cache(
    *,
    local_dados: Optional[dict],
    local_mtime: float,
    env_cache: Optional[Dict[str, Any]],
) -> bool:
    """Decide se o estado do cache compartilhado deve substituir o arquivo local."""
    if not env_cache or not isinstance(env_cache.get("state"), dict):
        return False
    if local_dados is None:
        return True

    local_auth = _storage_tem_auth_pap(local_dados)
    cache_auth = bool(env_cache.get("has_pap_auth"))

    # Local degradado (ex.: ~1,6 KB só Microsoft) e cache com sessão PAP íntegra.
    if not local_auth and cache_auth:
        return True
    # Local íntegro nunca deve ser regredido por cache degradado.
    if local_auth and not cache_auth:
        return False

    # Mesmo status de auth: vence cache estritamente mais novo (+1s de margem).
    cache_ts = float(env_cache.get("updated_at") or 0.0)
    return cache_ts > (local_mtime + _FRESHNESS_MARGIN_SECONDS)


def _mtime_seguro(caminho: str) -> float:
    try:
        return float(os.path.getmtime(caminho))
    except OSError:
        return 0.0


def localizar_sessao_com_metadados(
    empresa_id: int,
    matricula: str,
) -> Tuple[Optional[str], str, float]:
    """Retorna (caminho_ou_None, origem, updated_at) — origem: local|fallback|cache|nenhuma."""
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    if not tt:
        return None, "nenhuma", 0.0

    primario = caminho_sessao(emp, tt)
    local_dados = _ler_json(primario) if os.path.isfile(primario) else None
    local_mtime = _mtime_seguro(primario) if local_dados is not None else 0.0

    origem_disco = "local" if local_dados is not None else "nenhuma"
    caminho_disco = primario if local_dados is not None else None

    if local_dados is None:
        for pasta in diretorios_fallback():
            candidato = caminho_sessao(emp, tt, pasta)
            dados_fb = _ler_json(candidato) if os.path.isfile(candidato) else None
            if dados_fb is not None:
                local_dados = dados_fb
                local_mtime = _mtime_seguro(candidato)
                origem_disco = "fallback"
                caminho_disco = candidato
                break

    env_cache = _ler_envelope_cache(emp, tt)
    if _deve_preferir_cache(
        local_dados=local_dados,
        local_mtime=local_mtime,
        env_cache=env_cache,
    ):
        assert env_cache is not None
        cache_ts = float(env_cache.get("updated_at") or 0.0)
        if _gravar_json(primario, env_cache["state"], mtime=cache_ts if cache_ts > 0 else None):
            ts_final = cache_ts if cache_ts > 0 else _mtime_seguro(primario)
            logger.info(
                "[PAP] Sessão emp=%s %s sincronizada do cache → %s (has_pap_auth=%s)",
                emp,
                tt,
                os.path.basename(primario),
                bool(env_cache.get("has_pap_auth")),
            )
            return primario, "cache", ts_final
        if caminho_disco and os.path.isfile(caminho_disco):
            return caminho_disco, origem_disco, local_mtime
        return None, "cache", cache_ts

    if caminho_disco and os.path.isfile(caminho_disco):
        return caminho_disco, origem_disco, local_mtime

    return None, "nenhuma", 0.0


def localizar_sessao(empresa_id: int, matricula: str) -> Tuple[Optional[str], str]:
    caminho, origem, _updated_at = localizar_sessao_com_metadados(empresa_id, matricula)
    return caminho, origem


def preparar_sessao_com_metadados(
    empresa_id: int,
    matricula: str,
) -> Tuple[Optional[str], str, float]:
    """Garante arquivo local atualizado antes do Playwright e retorna (caminho, origem, updated_at)."""
    emp = _validar_empresa_id(empresa_id)
    garantir_diretorios(emp)
    caminho, origem, updated_at = localizar_sessao_com_metadados(emp, matricula)
    tt = _normalizar_matricula(matricula) or "?"

    if origem == "fallback" and caminho:
        destino = caminho_sessao(emp, tt)
        try:
            if os.path.abspath(caminho) != os.path.abspath(destino):
                shutil.copy2(caminho, destino)
                caminho = destino
                logger.info(
                    "[PAP] Sessão encontrada para emp=%s %s (fallback) — copiada para o volume local.",
                    emp,
                    tt,
                )
            else:
                logger.info("[PAP] Sessão encontrada para emp=%s %s (fallback).", emp, tt)
        except OSError as exc:
            logger.warning(
                "[PAP] Sessão fallback de emp=%s %s não copiou (%s); usando origem.",
                emp,
                tt,
                type(exc).__name__,
            )
    elif origem == "local":
        logger.info("[PAP] Sessão encontrada para emp=%s %s (volume local).", emp, tt)
    elif origem == "cache":
        logger.info("[PAP] Sessão encontrada para emp=%s %s (cache compartilhado).", emp, tt)
    else:
        logger.info("[PAP] Sem sessão — emp=%s %s vai precisar MFA se a Microsoft pedir.", emp, tt)

    valido = bool(caminho and os.path.isfile(caminho))
    return (caminho if valido else None), origem, (updated_at if valido else 0.0)


def preparar_sessao_para_login(empresa_id: int, matricula: str) -> Tuple[Optional[str], str]:
    caminho, origem, _updated_at = preparar_sessao_com_metadados(empresa_id, matricula)
    return caminho, origem


def espelhar_arquivo_sessao(
    empresa_id: int,
    matricula: str,
    caminho_origem: Optional[str] = None,
) -> bool:
    """Após Playwright salvar o storage_state, replica para fallbacks + cache."""
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    if not tt:
        return False
    origem = caminho_origem or caminho_sessao(emp, tt)
    dados = _ler_json(origem)
    if not dados:
        return False

    agora = max(time.time(), _mtime_seguro(origem))
    ok = True
    for pasta in todos_diretorios():
        destino = caminho_sessao(emp, tt, pasta)
        if os.path.abspath(destino) == os.path.abspath(origem):
            continue
        if not _gravar_json(destino, dados, mtime=agora):
            ok = False

    if not _gravar_cache(emp, tt, dados, updated_at=agora):
        ok = False
    else:
        logger.info(
            "[PAP] Sessão emp=%s %s espelhada no cache compartilhado (has_pap_auth=%s).",
            emp,
            tt,
            _storage_tem_auth_pap(dados),
        )
    return ok


def gravar_sessao_dados(empresa_id: int, matricula: str, dados: dict) -> bool:
    """Grava dict de storage_state no primary, fallbacks e cache (escrita atômica)."""
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    if not tt or not isinstance(dados, dict):
        return False
    garantir_diretorios(emp)
    primario = caminho_sessao(emp, tt)
    if not _gravar_json(primario, dados):
        return False
    return espelhar_arquivo_sessao(emp, tt, primario)


def invalidar_sessao(
    empresa_id: int,
    matricula: str,
    *,
    preservar_microsoft: bool = False,
    filtrar_dispositivo=None,
) -> None:
    """Remove sessão local/fallback/cache da empresa. Com preservar_microsoft, mantém cookies MS."""
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    if not tt:
        return

    primario = caminho_sessao(emp, tt)
    if preservar_microsoft and filtrar_dispositivo and os.path.isfile(primario):
        dados = _ler_json(primario)
        if dados:
            filtrado = filtrar_dispositivo(dados)
            if filtrado:
                # Mantém fallback MS no disco local sem destruir sessão PAP saudável no Redis.
                _gravar_json(primario, filtrado)
                _gravar_cache(emp, tt, filtrado)
                return

    for pasta in todos_diretorios():
        caminho = caminho_sessao(emp, tt, pasta)
        if not os.path.isfile(caminho):
            continue
        try:
            os.remove(caminho)
            logger.info("[PAP] Storage state invalidado: %s", caminho)
        except OSError as exc:
            logger.warning("[PAP] Falha ao remover storage state: %s", exc)
    _apagar_cache(emp, tt)


def caminhos_existentes(empresa_id: int, matricula: str) -> Iterable[str]:
    emp = _validar_empresa_id(empresa_id)
    tt = _normalizar_matricula(matricula)
    for pasta in todos_diretorios():
        caminho = caminho_sessao(emp, tt, pasta)
        if os.path.isfile(caminho):
            yield caminho
