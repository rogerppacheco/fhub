"""
Fila de jobs PAP em PostgreSQL — isola Playwright do serviço web sem Redis.
"""
from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.db import IntegrityError, models, transaction
from django.utils import timezone

logger = logging.getLogger(__name__)


class PapJobFila(models.Model):
    STATUS_PENDENTE = "pendente"
    STATUS_PROCESSANDO = "processando"
    STATUS_CONCLUIDO = "concluido"
    STATUS_ERRO = "erro"

    STATUS_CHOICES = [
        (STATUS_PENDENTE, "Pendente"),
        (STATUS_PROCESSANDO, "Processando"),
        (STATUS_CONCLUIDO, "Concluído"),
        (STATUS_ERRO, "Erro"),
    ]

    empresa = models.ForeignKey(
        "tenants.Empresa",
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        db_index=True,
        related_name="pap_jobs_fila",
    )
    tipo = models.CharField(max_length=64, db_index=True)
    payload = models.JSONField(default=dict)
    status = models.CharField(
        max_length=16,
        choices=STATUS_CHOICES,
        default=STATUS_PENDENTE,
        db_index=True,
    )
    prioridade = models.SmallIntegerField(default=5, db_index=True)
    tentativas = models.PositiveSmallIntegerField(default=0)
    max_tentativas = models.PositiveSmallIntegerField(default=2)
    erro = models.TextField(blank=True, default="")
    criado_em = models.DateTimeField(auto_now_add=True, db_index=True)
    iniciado_em = models.DateTimeField(null=True, blank=True)
    concluido_em = models.DateTimeField(null=True, blank=True)
    telefone = models.CharField(max_length=32, blank=True, default="", db_index=True)
    CANAL_WHATSAPP = "WHATSAPP"
    CANAL_WEB_ASSISTENTE = "WEB_ASSISTENTE"
    CANAL_CHOICES = [
        (CANAL_WHATSAPP, "WhatsApp"),
        (CANAL_WEB_ASSISTENTE, "Assistente web"),
    ]
    canal_retorno = models.CharField(
        max_length=20,
        choices=CANAL_CHOICES,
        default=CANAL_WHATSAPP,
        db_index=True,
    )
    chave_idempotencia = models.CharField(max_length=80, null=True, blank=True)
    assistente_job = models.ForeignKey(
        "crm_app.AssistenteJob",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="pap_jobs",
    )
    solicitado_por = models.ForeignKey(
        "usuarios.Usuario",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="pap_jobs_solicitados",
    )
    resultado_json = models.JSONField(null=True, blank=True)
    etapa_atual = models.CharField(max_length=32, null=True, blank=True)
    mfa_expira_em = models.DateTimeField(null=True, blank=True)
    nao_reenfileirar_automaticamente = models.BooleanField(default=False)

    class Meta:
        db_table = "crm_pap_job_fila"
        ordering = ["prioridade", "criado_em"]
        indexes = [
            models.Index(fields=["status", "prioridade", "criado_em"]),
            models.Index(fields=["canal_retorno", "status"]),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["empresa", "chave_idempotencia"],
                condition=models.Q(chave_idempotencia__isnull=False)
                & ~models.Q(chave_idempotencia=""),
                name="uniq_pap_job_empresa_idempotencia",
            ),
        ]

    def __str__(self) -> str:
        return f"PapJobFila({self.id}, {self.tipo}, {self.status})"


def _resolver_empresa_id_enfileiramento(
    payload: dict[str, Any],
    *,
    empresa=None,
    empresa_id: int | None = None,
) -> int | None:
    """Resolve empresa_id do job sem fallback hardcoded para nenhuma empresa específica."""
    if empresa is not None and getattr(empresa, "pk", None):
        return int(empresa.pk)
    if empresa_id is not None:
        return int(empresa_id)
    raw_payload = (payload or {}).get("empresa_id")
    if raw_payload is not None:
        try:
            emp_int = int(raw_payload)
            if emp_int > 0:
                return emp_int
        except (TypeError, ValueError):
            pass
    try:
        from tenants.utils import get_current_tenant

        tenant_atual = get_current_tenant()
        if tenant_atual is not None and getattr(tenant_atual, "pk", None):
            return int(tenant_atual.pk)
    except Exception:
        pass
    usuario_id = (payload or {}).get("usuario_id")
    if usuario_id:
        try:
            from usuarios.models import Usuario

            emp_u = (
                Usuario.objects.filter(pk=usuario_id)
                .values_list("empresa_id", flat=True)
                .first()
            )
            if emp_u:
                return int(emp_u)
        except Exception:
            pass
    return None


def _canal_normalizado(canal_retorno: str | None) -> str:
    canal = (canal_retorno or PapJobFila.CANAL_WHATSAPP).strip().upper()
    if canal not in {PapJobFila.CANAL_WHATSAPP, PapJobFila.CANAL_WEB_ASSISTENTE}:
        return PapJobFila.CANAL_WHATSAPP
    return canal


def enfileirar_job_pap(
    tipo: str,
    payload: dict[str, Any],
    *,
    telefone: str = "",
    prioridade: int = 5,
    empresa=None,
    empresa_id: int | None = None,
    canal_retorno: str = PapJobFila.CANAL_WHATSAPP,
    chave_idempotencia: str | None = None,
    assistente_job=None,
    solicitado_por=None,
    nao_reenfileirar_automaticamente: bool = False,
    max_tentativas: int | None = None,
) -> PapJobFila:
    payload_copia = dict(payload or {})
    emp_id = _resolver_empresa_id_enfileiramento(
        payload_copia,
        empresa=empresa,
        empresa_id=empresa_id,
    )
    if emp_id is not None and "empresa_id" not in payload_copia:
        payload_copia["empresa_id"] = emp_id
    canal = _canal_normalizado(canal_retorno)
    chave = (chave_idempotencia or "").strip() or None
    if chave and emp_id:
        existente = (
            PapJobFila.objects.filter(empresa_id=emp_id, chave_idempotencia=chave)
            .order_by("id")
            .first()
        )
        if existente is not None:
            return existente
    extras: dict[str, Any] = {
        "canal_retorno": canal,
        "chave_idempotencia": chave,
        "nao_reenfileirar_automaticamente": bool(nao_reenfileirar_automaticamente),
    }
    if assistente_job is not None:
        extras["assistente_job"] = assistente_job
    if solicitado_por is not None:
        extras["solicitado_por"] = solicitado_por
    if max_tentativas is not None:
        extras["max_tentativas"] = max_tentativas
    try:
        job = PapJobFila.objects.create(
            empresa_id=emp_id,
            tipo=tipo,
            payload=payload_copia,
            telefone=telefone or "",
            prioridade=prioridade,
            **extras,
        )
    except IntegrityError:
        if chave and emp_id:
            existente = (
                PapJobFila.objects.filter(empresa_id=emp_id, chave_idempotencia=chave)
                .order_by("id")
                .first()
            )
            if existente is not None:
                return existente
        raise
    logger.info(
        "[PAP_FILA] Job %s enfileirado tipo=%s empresa_id=%s canal=%s",
        job.id,
        tipo,
        emp_id,
        canal,
    )
    if getattr(settings, "PAP_CELERY_DISPATCH", False):
        transaction.on_commit(lambda: _despachar_celery(job.id))
    return job


def _despachar_celery(job_id: int) -> None:
    """Publica o job no Celery. Se falhar, o job segue pendente no PostgreSQL."""
    try:
        # Registra o app Celery configurado; sem ele o shared_task publica no broker padrão (localhost).
        import core_config.celery  # noqa: F401
        from crm_app.tasks_celery import processar_job_pap_celery

        processar_job_pap_celery.delay(job_id)
        logger.info("[CELERY] Job %s enviado para o Redis.", job_id)
    except Exception:
        logger.exception("[CELERY] Erro ao despachar job %s; segue pendente no PostgreSQL.", job_id)


def reivindicar_proximo_job() -> PapJobFila | None:
    """Claim atômico do próximo job pendente (SELECT FOR UPDATE SKIP LOCKED)."""
    with transaction.atomic():
        job = (
            PapJobFila.objects.select_for_update(skip_locked=True)
            .filter(status=PapJobFila.STATUS_PENDENTE)
            .order_by("prioridade", "criado_em")
            .first()
        )
        if not job:
            return None
        job.status = PapJobFila.STATUS_PROCESSANDO
        job.iniciado_em = timezone.now()
        job.tentativas = (job.tentativas or 0) + 1
        job.save(update_fields=["status", "iniciado_em", "tentativas"])
        return job


def _stale_processando_minutos() -> int:
    return int(getattr(settings, "PAP_JOB_STALE_PROCESSANDO_MINUTES", 12))


def _stale_pendente_minutos() -> int:
    """Pendentes acima disso já passaram do timeout do WhatsApp (STATUS ~3 min)."""
    return int(getattr(settings, "PAP_JOB_STALE_PENDENTE_MINUTES", 10))


def recuperar_jobs_pap_travados() -> dict[str, int]:
    """
    Recupera a fila quando o worker morre/trava no Playwright.

    - processando antigo: recola como pendente (se ainda há tentativas) ou erro
    - pendente antigo: marca erro (usuário já recebeu timeout no WhatsApp; reprocessar spamaria)
    """
    agora = timezone.now()
    limite_proc = agora - timedelta(minutes=_stale_processando_minutos())
    limite_pend = agora - timedelta(minutes=_stale_pendente_minutos())
    stats = {"processando_requeued": 0, "processando_erro": 0, "pendente_expirado": 0}

    travados = list(
        PapJobFila.objects.filter(
            status=PapJobFila.STATUS_PROCESSANDO,
            iniciado_em__lt=limite_proc,
        ).order_by("iniciado_em")[:100]
    )
    for job in travados:
        idade_criado_min = (agora - job.criado_em).total_seconds() / 60.0 if job.criado_em else 0
        web = job.canal_retorno == PapJobFila.CANAL_WEB_ASSISTENTE
        if web:
            msg = (
                f"Consulta do assistente interrompida: ficou em processamento "
                f"mais de {_stale_processando_minutos()} min."
            )
        else:
            msg = (
                f"Job abandonado: travado em processando desde {job.iniciado_em} "
                f"(>{_stale_processando_minutos()} min)."
            )
        sem_retry = bool(job.nao_reenfileirar_automaticamente) or int(job.max_tentativas or 2) <= 1
        # Jobs muito antigos: não reprocessar (WhatsApp já deu timeout ao usuário).
        if (
            idade_criado_min >= _stale_pendente_minutos()
            or (job.tentativas or 0) >= (job.max_tentativas or 2)
            or sem_retry
        ):
            job.status = PapJobFila.STATUS_ERRO
            job.concluido_em = agora
            job.erro = msg[:4000]
            campos = ["status", "concluido_em", "erro"]
            if sem_retry:
                job.etapa_atual = "REVISAO_MANUAL"
                campos.append("etapa_atual")
            job.save(update_fields=campos)
            if web:
                from crm_app.services.pap_job_processor import (
                    limpar_payload_sensivel,
                    registrar_resultado_web,
                )

                registrar_resultado_web(job, ok=False, mensagem=msg)
                limpar_payload_sensivel(job)
            stats["processando_erro"] += 1
            logger.warning(
                "[PAP_FILA] Job %s marcado erro (processando stale).",
                job.id,
            )
        else:
            job.status = PapJobFila.STATUS_PENDENTE
            job.iniciado_em = None
            job.erro = msg[:4000]
            job.save(update_fields=["status", "iniciado_em", "erro"])
            stats["processando_requeued"] += 1
            logger.warning("[PAP_FILA] Job %s recolocável (processando stale).", job.id)

    expirados = list(
        PapJobFila.objects.filter(
            status=PapJobFila.STATUS_PENDENTE,
            criado_em__lt=limite_pend,
        ).order_by("criado_em")[:500]
    )
    if expirados:
        whatsapp_ids = [
            job.id for job in expirados if job.canal_retorno != PapJobFila.CANAL_WEB_ASSISTENTE
        ]
        web_ids = [
            job.id for job in expirados if job.canal_retorno == PapJobFila.CANAL_WEB_ASSISTENTE
        ]
        n = 0
        if whatsapp_ids:
            msg = (
                f"Job expirado: ficou pendente >{_stale_pendente_minutos()} min "
                "(usuário já saiu do fluxo WhatsApp)."
            )
            n += PapJobFila.objects.filter(
                id__in=whatsapp_ids, status=PapJobFila.STATUS_PENDENTE
            ).update(
                status=PapJobFila.STATUS_ERRO,
                concluido_em=agora,
                erro=msg[:4000],
            )
        if web_ids:
            msg_web = (
                f"Consulta do assistente expirada: ficou pendente mais de "
                f"{_stale_pendente_minutos()} min."
            )
            n += PapJobFila.objects.filter(
                id__in=web_ids, status=PapJobFila.STATUS_PENDENTE
            ).update(
                status=PapJobFila.STATUS_ERRO,
                concluido_em=agora,
                erro=msg_web[:4000],
            )
        stats["pendente_expirado"] = n
        if n:
            logger.warning("[PAP_FILA] %s job(s) pendente(s) expirados.", n)

    return stats
