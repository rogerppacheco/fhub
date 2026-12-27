"""
Processamento de jobs da fila PAP (serviço dedicado).
"""
from __future__ import annotations

import logging
import traceback

from django.utils import timezone

from crm_app.db_resilience import (
    force_close_db_connections,
    is_db_connection_lost,
    retry_on_db_connection_error,
)
from crm_app.pap_job_fila import PapJobFila

logger = logging.getLogger(__name__)


def _bloqueio_operadora(job: PapJobFila) -> str:
    """
    Última barreira antes de abrir o navegador: confirma que o job pertence à
    operadora que usa o PAP Nio. Protege jobs enfileirados fora do webhook.
    """
    from crm_app.services.pap_operadora_guard import (
        MSG_PAP_DESATIVADO,
        bloqueio_por_documento,
        pap_nio_habilitado,
    )

    payload = job.payload or {}
    if _eh_web(job):
        from crm_app.services.pap_consulta_web import payload_para_bloqueio

        payload = payload_para_bloqueio(job)
    if job.tipo == "analise_credito":
        return "" if pap_nio_habilitado() else MSG_PAP_DESATIVADO
    if job.tipo in ("status_online", "consulta_pedido", "link_pagamento"):
        return bloqueio_por_documento(
            payload.get("cpf") or "", payload.get("os_filtro") or ""
        )
    return ""


_CHAVES_SENSIVEIS = (
    "cpf",
    "telefone",
    "documento",
    "email",
    "senha",
    "conta",
    "agencia",
    "banco",
    "digito",
    "cpf_representante",
    "celular",
    "documento_cifrado",
)


def _eh_web(job: PapJobFila) -> bool:
    return getattr(job, "canal_retorno", PapJobFila.CANAL_WHATSAPP) == PapJobFila.CANAL_WEB_ASSISTENTE


def limpar_payload_sensivel(job: PapJobFila) -> None:
    """Remove PII do payload do canal web, mantendo só metadados de auditoria."""
    if not _eh_web(job):
        return
    payload = dict(job.payload or {})
    limpo = {
        chave: valor
        for chave, valor in payload.items()
        if chave not in _CHAVES_SENSIVEIS
    }
    os_filtro = str(payload.get("os_filtro") or "")
    if os_filtro:
        limpo["os_filtro"] = f"***{os_filtro[-4:]}" if len(os_filtro) > 4 else "***"
    job.payload = limpo
    job.save(update_fields=["payload"])


def _resultado_sanitizado(job: PapJobFila, *, ok: bool, mensagem: str) -> dict:
    card = getattr(job, "_resultado_web", None)
    if ok and isinstance(card, dict):
        return {
            "ok": True,
            "tipo": job.tipo,
            "canal": PapJobFila.CANAL_WEB_ASSISTENTE,
            "etapa": job.etapa_atual or "CONCLUIDO",
            **card,
        }
    return {
        "ok": ok,
        "tipo": job.tipo,
        "canal": PapJobFila.CANAL_WEB_ASSISTENTE,
        "mensagem": mensagem[:240],
        "titulo": "Consulta",
        "resumo": mensagem[:240],
        "etapa": job.etapa_atual or "",
        "badges": [{"texto": "Erro", "tom": "alerta"}] if not ok else [{"texto": "Concluído", "tom": "ok"}],
    }


def registrar_resultado_web(job: PapJobFila, *, ok: bool, mensagem: str) -> None:
    if not _eh_web(job):
        return
    job.resultado_json = _resultado_sanitizado(job, ok=ok, mensagem=mensagem)
    job.save(update_fields=["resultado_json"])
    _atualizar_assistente_job(job, ok=ok, mensagem=mensagem)


def _atualizar_assistente_job(job: PapJobFila, *, ok: bool, mensagem: str) -> None:
    if not job.assistente_job_id:
        return
    from crm_app.assistente_models import AssistenteJob

    status = AssistenteJob.STATUS_CONCLUIDO if ok else AssistenteJob.STATUS_ERRO
    AssistenteJob.all_objects.filter(pk=job.assistente_job_id).update(
        status=status,
        resultado=_resultado_sanitizado(job, ok=ok, mensagem=mensagem),
        erro_msg="" if ok else mensagem[:500],
        parametros_execucao={},
    )


def _notificar_falha_definitiva(job: PapJobFila) -> None:
    """Evita deixar o usuário aguardando quando o handler nem consegue iniciar."""
    if _eh_web(job):
        return
    payload = job.payload or {}
    telefone = str(payload.get("telefone") or job.telefone or "").strip()
    if not telefone:
        return

    try:
        from crm_app.models import SessaoWhatsapp
        from crm_app.whatsapp_service import WhatsAppService

        mensagens = {
            "analise_credito": (
                "❌ Não foi possível processar a consulta de crédito agora. "
                "Digite *CRÉDITO* para tentar novamente."
            ),
            "status_online": (
                "❌ Não foi possível concluir a consulta de status agora. "
                "Digite *STATUS* para tentar novamente."
            ),
            "link_pagamento": (
                "❌ Não foi possível reenviar o link de pagamento agora. "
                "Digite *LINK* para tentar novamente."
            ),
            "consulta_pedido": (
                "❌ Não foi possível concluir a consulta do pedido agora. "
                "Tente novamente em alguns instantes."
            ),
        }
        mensagem = mensagens.get(
            job.tipo,
            "❌ Não foi possível concluir sua consulta agora. Tente novamente.",
        )
        WhatsAppService().enviar_mensagem_texto(telefone, mensagem)
        SessaoWhatsapp.objects.filter(telefone=telefone).update(
            etapa="inicial",
            dados_temp={},
        )
    except Exception:
        logger.exception(
            "[PAP_WORKER] Falha ao avisar usuário sobre erro definitivo do job %s",
            job.id,
        )


def _executar_handler(job: PapJobFila) -> None:
    from crm_app.whatsapp_webhook_handler import (
        _executar_analise_credito_background,
        _executar_consulta_pedido_background,
        _executar_consulta_status_online_background,
        _executar_envio_link_pagamento_background,
    )

    bloqueio = _bloqueio_operadora(job)
    if bloqueio:
        logger.warning(
            "[PAP_WORKER] Job %s tipo=%s bloqueado: operadora não usa PAP Nio.",
            job.id,
            job.tipo,
        )
        if _eh_web(job):
            raise RuntimeError("operadora_sem_pap")
        from crm_app.whatsapp_service import WhatsAppService

        WhatsAppService().enviar_mensagem_texto(job.telefone, bloqueio)
        return

    if _eh_web(job):
        if job.tipo == "link_pagamento":
            raise RuntimeError("Consulta ao PAP indisponível.")
        from crm_app.services.pap_consulta_web import ConsultaWebErro, executar_consulta_web

        try:
            job._resultado_web = executar_consulta_web(job)
        except ConsultaWebErro as exc:
            raise RuntimeError(exc.mensagem) from exc
        return

    handlers = {
        "status_online": lambda p: _executar_consulta_status_online_background(
            p["telefone"],
            p["cpf"],
            p.get("os_filtro"),
            p.get("run_id"),
        ),
        "link_pagamento": lambda p: _executar_envio_link_pagamento_background(
            p["telefone"],
            p["cpf"],
            p.get("os_filtro"),
            p.get("run_id"),
        ),
        "analise_credito": lambda p: _executar_analise_credito_background(
            p["telefone"],
            p["usuario_id"],
            p["documento"],
            p.get("cpf_representante"),
        ),
        "consulta_pedido": lambda p: _executar_consulta_pedido_background(
            p["telefone"],
            p["usuario_id"],
            p["cpf"],
        ),
    }
    handler = handlers.get(job.tipo)
    if not handler:
        raise ValueError(f"Tipo de job PAP desconhecido: {job.tipo}")
    handler(job.payload or {})


def _persistir_status_job(
    job: PapJobFila,
    *,
    status: str,
    erro: str = "",
    concluir: bool = False,
) -> None:
    """
    Persiste status com reconexão.

    Após Playwright longo a conexão costuma estar morta; sem retry o worker crasha.
    """

    def _save() -> None:
        force_close_db_connections()
        job.status = status
        job.erro = (erro or "")[:4000]
        fields = ["status", "erro"]
        if concluir:
            job.concluido_em = timezone.now()
            fields.append("concluido_em")
        job.save(update_fields=fields)

    try:
        retry_on_db_connection_error(
            _save,
            retries=3,
            label=f"pap_job_{job.id}_status={status}",
        )
    except Exception:
        # Último recurso: UPDATE via QuerySet (evita estado stale do instance).
        logger.exception(
            "[PAP_WORKER] Save do job %s falhou; tentando update direto",
            job.id,
        )
        force_close_db_connections()
        update_kwargs: dict = {"status": status, "erro": (erro or "")[:4000]}
        if concluir:
            update_kwargs["concluido_em"] = timezone.now()
        PapJobFila.objects.filter(pk=job.id).update(**update_kwargs)


def resolver_empresa_do_job(job: PapJobFila):
    """Resolve a instância Empresa associada ao job sem fallback hardcoded para Matriz."""
    emp_id = getattr(job, "empresa_id", None)
    if not emp_id:
        raw = (job.payload or {}).get("empresa_id")
        try:
            emp_id = int(raw) if raw is not None else None
        except (TypeError, ValueError):
            emp_id = None
    if not emp_id or emp_id <= 0:
        return None
    from tenants.models import Empresa

    return Empresa.objects.filter(pk=emp_id).first()


def processar_job(
    job: PapJobFila,
    *,
    handler_executor=None,
) -> bool:
    """Executa um job dentro do tenant_context da empresa do job e atualiza status.

    Quando `handler_executor` é fornecido (modo warm em thread dedicada), apenas
    `_executar_handler(job)` é despachado para a thread dedicada do Playwright
    (que herda `tenant_context(empresa)` via `submeter`), enquanto persistência
    de status e notificações permanecem na main thread.
    """
    from concurrent.futures import TimeoutError as FuturesTimeoutError
    from contextlib import nullcontext
    from tenants.utils import tenant_context

    force_close_db_connections()
    empresa = resolver_empresa_do_job(job)
    try:
        logger.info(
            "[PAP_WORKER] Processando job %s tipo=%s empresa_id=%s",
            job.id,
            job.tipo,
            getattr(empresa, "pk", None),
        )
        with (tenant_context(empresa) if empresa is not None else nullcontext()):
            if handler_executor is not None:
                handler_executor(lambda: _executar_handler(job))
            else:
                _executar_handler(job)
        _persistir_status_job(
            job,
            status=PapJobFila.STATUS_CONCLUIDO,
            erro="",
            concluir=True,
        )
        if _eh_web(job):
            job.etapa_atual = "CONCLUIDO"
            job.mfa_expira_em = None
            job.save(update_fields=["etapa_atual", "mfa_expira_em"])
            registrar_resultado_web(job, ok=True, mensagem="Consulta concluída.")
        return True
    except FuturesTimeoutError:
        # Watchdog do run_pap_worker assume o tratamento de timeout sem corrida com em_uso.
        raise
    except Exception as exc:
        tb = traceback.format_exc()
        if _eh_web(job):
            logger.error("[PAP_WORKER] Erro no job web %s", job.id)
        else:
            logger.error("[PAP_WORKER] Erro job %s: %s", job.id, exc)
        # Erro de conexão no meio do handler: não reprocessar cegamente se já
        # esgotou tentativas; mas reconectar para gravar o status.
        if is_db_connection_lost(exc):
            force_close_db_connections()
        erro_txt = f"{exc}\n{tb}"
        if _eh_web(job):
            from crm_app.services.pap_saida_consulta import mensagem_erro_amigavel

            bruto = str(exc)
            if bruto in (
                "operadora_sem_pap",
                "A consulta ao PAP não está disponível para esta operadora.",
            ) or "operadora" in bruto:
                erro_txt = "A consulta ao PAP não está disponível para esta operadora."
            elif bruto.startswith("Não foi") or bruto.startswith("A ") or bruto.startswith("Documento") or bruto.startswith("Já há"):
                erro_txt = bruto[:240]
            else:
                erro_txt = mensagem_erro_amigavel(bruto)
        sem_retry = bool(job.nao_reenfileirar_automaticamente) or int(job.max_tentativas or 2) <= 1
        try:
            if job.tentativas < job.max_tentativas and not sem_retry:
                _persistir_status_job(
                    job,
                    status=PapJobFila.STATUS_PENDENTE,
                    erro=erro_txt,
                    concluir=False,
                )
                return False
            _persistir_status_job(
                job,
                status=PapJobFila.STATUS_ERRO,
                erro=erro_txt,
                concluir=True,
            )
            if sem_retry:
                job.etapa_atual = "REVISAO_MANUAL"
                job.save(update_fields=["etapa_atual"])
            if _eh_web(job):
                registrar_resultado_web(job, ok=False, mensagem=erro_txt)
            with (tenant_context(empresa) if empresa is not None else nullcontext()):
                _notificar_falha_definitiva(job)
        except Exception:
            # Nunca deixar falha de persistência derrubar o processo do worker.
            logger.exception(
                "[PAP_WORKER] Não foi possível persistir status do job %s",
                job.id,
            )
        return False
    finally:
        try:
            job.refresh_from_db()
            if _eh_web(job) and job.status in (
                PapJobFila.STATUS_CONCLUIDO,
                PapJobFila.STATUS_ERRO,
            ):
                limpar_payload_sensivel(job)
        except Exception:
            logger.exception("[PAP_WORKER] Falha ao limpar payload do job %s", job.id)
        force_close_db_connections()
