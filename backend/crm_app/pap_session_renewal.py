"""Renovação preventiva multitenant de sessões PAP (keep-alive ~45 min).

Em idle, o worker percorre as empresas ativas (sem hardcode de empresa_id) e
renova no máximo 1 robô BO livre cuja última renovação passou do intervalo,
reaproveitando o **mesmo** `PapWarmSessionHolder` quente (sem abrir 2º Chromium).
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional, Tuple

from django.conf import settings
from django.db import transaction
from django.utils import timezone

from crm_app import pap_session_store
from tenants.utils import empresas_ativas_para_job, tenant_context

logger = logging.getLogger(__name__)

_RENEW_TELEFONE = "system-renew"
_DEFAULT_INTERVAL_MIN = 45


def renew_enabled() -> bool:
    return bool(getattr(settings, "PAP_SESSION_RENEW_ENABLED", True))


def renew_interval_seconds() -> float:
    try:
        minutos = float(
            getattr(settings, "PAP_SESSION_RENEW_INTERVAL_MINUTES", _DEFAULT_INTERVAL_MIN)
            or _DEFAULT_INTERVAL_MIN
        )
    except (TypeError, ValueError):
        minutos = float(_DEFAULT_INTERVAL_MIN)
    return max(60.0, minutos * 60.0)


def telefones_aviso_renew() -> List[str]:
    bruto = str(getattr(settings, "PAP_MFA_RENEW_WHATSAPP", "") or "").strip()
    if not bruto:
        return []
    saida: List[str] = []
    for parte in bruto.replace(";", ",").split(","):
        tel = "".join(ch for ch in parte.strip() if ch.isdigit())
        if tel and tel not in saida:
            saida.append(tel)
    return saida


def marcar_renovacao_ok(empresa_id: int, matricula: str) -> None:
    pap_session_store.registrar_renovacao_ts(empresa_id, matricula, time.time())


def renovacao_recente(empresa_id: int, matricula: str) -> bool:
    ts = pap_session_store.obter_ultima_renovacao_ts(empresa_id, matricula)
    if ts <= 0:
        return False
    return (time.time() - ts) < renew_interval_seconds()


def listar_bos_candidatos(*, empresa_id: Optional[int] = None) -> List[Any]:
    """Lista robôs WHATSAPP_BOT livres de todas as empresas ativas (ou só de empresa_id)."""
    from crm_app.pool_bo_pap import _limpar_locks_expirados
    from usuarios.models import CredencialRoboPAP

    candidatos: List[Any] = []
    for empresa in empresas_ativas_para_job(empresa_id=empresa_id):
        with tenant_context(empresa):
            _limpar_locks_expirados(empresa_id=empresa.pk)
            bos = list(
                CredencialRoboPAP.objects.filter(
                    empresa_id=empresa.pk,
                    funcao="WHATSAPP_BOT",
                    ativo=True,
                    em_uso=False,
                )
                .exclude(matricula="")
                .exclude(senha="")
                .select_related("empresa")
                .order_by("ultimo_uso", "id")
            )
            candidatos.extend(bos)
    candidatos.sort(
        key=lambda b: (
            b.ultimo_uso.timestamp() if getattr(b, "ultimo_uso", None) else 0.0,
            int(getattr(b, "empresa_id", 0) or 0),
            int(b.id),
        )
    )
    return candidatos


def _alocar_bo(bo) -> bool:
    from usuarios.models import CredencialRoboPAP

    emp = getattr(bo, "empresa", None)
    emp_id = getattr(bo, "empresa_id", None)
    if not emp_id:
        return False
    try:
        with tenant_context(emp) if emp is not None else tenant_context(None):
            with transaction.atomic():
                robo = CredencialRoboPAP.objects.select_for_update().get(
                    id=bo.id,
                    empresa_id=emp_id,
                )
                if robo.em_uso:
                    return False
                robo.em_uso = True
                robo.ultimo_uso = timezone.now()
                robo.save(update_fields=["em_uso", "ultimo_uso"])
        logger.info("[PAP RENEW] Robô emp=%s %s alocado para renovação.", emp_id, bo.matricula)
        return True
    except Exception as exc:
        logger.warning(
            "[PAP RENEW] Não alocou emp=%s %s: %s",
            emp_id,
            getattr(bo, "matricula", "?"),
            type(exc).__name__,
        )
        return False


def _liberar_bo(bo) -> None:
    from crm_app.pool_bo_pap import liberar_bo

    emp = getattr(bo, "empresa", None)
    emp_id = getattr(bo, "empresa_id", None)
    try:
        if emp is not None:
            with tenant_context(emp):
                liberar_bo(bo.id, _RENEW_TELEFONE, empresa_id=emp_id)
        else:
            liberar_bo(bo.id, _RENEW_TELEFONE, empresa_id=emp_id)
    except Exception:
        logger.exception(
            "[PAP RENEW] Falha ao liberar robô emp=%s id=%s",
            emp_id,
            getattr(bo, "id", "?"),
        )


def renovar_sessao_bo(
    bo,
    *,
    telefone_aviso: str = "",
    warm_holder: Optional[Any] = None,
) -> Tuple[bool, str]:
    """Renova sessão do BO no tenant da empresa. Reaproveita warm_holder se informado."""
    from crm_app.services_pap_nio import PAPNioAutomation

    emp = getattr(bo, "empresa", None)
    emp_id = getattr(bo, "empresa_id", None)
    matricula = (getattr(bo, "matricula", "") or "").strip()
    senha = (getattr(bo, "senha", "") or "").strip()
    if not emp_id or not matricula or not senha:
        return False, "credencial incompleta ou sem empresa_id"

    telefones = telefones_aviso_renew()
    telefone = (telefone_aviso or "").strip() or (telefones[0] if telefones else "")
    telefone_destino = ",".join(telefones) if len(telefones) > 1 else telefone

    def _executar() -> Tuple[bool, str]:
        if warm_holder is not None:
            try:
                ok, msg = warm_holder.renovar_sessao(bo, telefone_aviso=telefone_destino)
                if ok:
                    marcar_renovacao_ok(int(emp_id), matricula)
                    logger.info(
                        "[PAP RENEW] Renovação quente OK: emp=%s %s (%s)",
                        emp_id,
                        matricula,
                        msg,
                    )
                    return True, msg or "ok"
                logger.warning(
                    "[PAP RENEW] Renovação quente falhou: emp=%s %s — %s",
                    emp_id,
                    matricula,
                    msg,
                )
                return False, msg or "falha"
            except Exception as exc:
                logger.exception(
                    "[PAP RENEW] Renovação quente exceção: emp=%s %s",
                    emp_id,
                    matricula,
                )
                return False, str(exc)

        pap = PAPNioAutomation(
            matricula_pap=matricula,
            senha_pap=senha,
            vendedor_nome=f"Renew-{matricula}",
            telefone_aviso_mfa=telefone_destino,
            empresa_id=int(emp_id),
        )
        try:
            ok, msg = pap.iniciar_sessao()
            if ok:
                marcar_renovacao_ok(int(emp_id), matricula)
                logger.info(
                    "[PAP RENEW] Renovação cold OK: emp=%s %s (%s)",
                    emp_id,
                    matricula,
                    msg,
                )
                return True, msg or "ok"
            logger.warning(
                "[PAP RENEW] Renovação cold falhou: emp=%s %s — %s",
                emp_id,
                matricula,
                msg,
            )
            return False, msg or "falha"
        except Exception as exc:
            logger.exception("[PAP RENEW] Renovação cold exceção: emp=%s %s", emp_id, matricula)
            return False, str(exc)
        finally:
            try:
                pap._fechar_sessao()
            except Exception:
                pass

    if emp is not None:
        with tenant_context(emp):
            return _executar()
    return _executar()


def escolher_proximo_bo_para_renovar(
    *,
    ignorar_recente: bool = False,
    empresa_id: Optional[int] = None,
) -> Optional[Any]:
    for bo in listar_bos_candidatos(empresa_id=empresa_id):
        emp_id = getattr(bo, "empresa_id", None)
        if not emp_id:
            continue
        if not ignorar_recente and renovacao_recente(int(emp_id), bo.matricula):
            continue
        return bo
    return None


def renovar_sessoes_pap_pendentes(
    *,
    max_bos: int = 1,
    force: bool = False,
    empresa_id: Optional[int] = None,
    warm_holder: Optional[Any] = None,
) -> Dict[str, Any]:
    """Renova até `max_bos` robôs livres cuja última renovação passou do intervalo."""
    resumo: Dict[str, Any] = {
        "enabled": renew_enabled(),
        "tentados": 0,
        "ok": 0,
        "falha": 0,
        "pulados": 0,
        "detalhes": [],
    }
    if not renew_enabled() and not force:
        return resumo

    limite = max(1, int(max_bos or 1))
    vistos: set[int] = set()
    while resumo["tentados"] < limite:
        bo = escolher_proximo_bo_para_renovar(
            ignorar_recente=force,
            empresa_id=empresa_id,
        )
        if not bo:
            break
        if bo.id in vistos:
            break
        vistos.add(bo.id)
        if not _alocar_bo(bo):
            resumo["pulados"] += 1
            continue
        resumo["tentados"] += 1
        try:
            ok, msg = renovar_sessao_bo(bo, warm_holder=warm_holder)
            resumo["detalhes"].append(
                {
                    "empresa_id": bo.empresa_id,
                    "matricula": bo.matricula,
                    "ok": ok,
                    "mensagem": (msg or "")[:300],
                }
            )
            if ok:
                resumo["ok"] += 1
            else:
                resumo["falha"] += 1
        finally:
            _liberar_bo(bo)
    return resumo


_ultimo_ciclo_renew_monotonic: float = 0.0


def deve_tentar_renovacao_no_idle(agora: Optional[float] = None) -> bool:
    global _ultimo_ciclo_renew_monotonic
    if not renew_enabled():
        return False
    agora = time.monotonic() if agora is None else agora
    if _ultimo_ciclo_renew_monotonic <= 0:
        return True
    return (agora - _ultimo_ciclo_renew_monotonic) >= renew_interval_seconds()


def marcar_ciclo_renew_executado(agora: Optional[float] = None) -> None:
    global _ultimo_ciclo_renew_monotonic
    _ultimo_ciclo_renew_monotonic = time.monotonic() if agora is None else agora


def tentar_renovacao_no_idle_worker(
    *,
    warm_holder: Optional[Any] = None,
    empresa_id: Optional[int] = None,
) -> Optional[Dict[str, Any]]:
    """Hook do run_pap_worker: no máximo um BO por ciclo de intervalo, sem abrir 2º Chromium."""
    if not deve_tentar_renovacao_no_idle():
        return None
    marcar_ciclo_renew_executado()
    resumo = renovar_sessoes_pap_pendentes(
        max_bos=1,
        empresa_id=empresa_id,
        warm_holder=warm_holder,
    )
    if resumo.get("tentados"):
        logger.info(
            "[PAP RENEW] Ciclo idle: tentados=%s ok=%s falha=%s",
            resumo["tentados"],
            resumo["ok"],
            resumo["falha"],
        )
    return resumo
