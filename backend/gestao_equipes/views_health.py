"""
Endpoints de saúde para probe do Railway e monitoramento interno.
"""
from __future__ import annotations

import hmac
import io
import logging
import os
import time
from typing import Any

from django.conf import settings
from django.core.cache import cache
from django.db import connection
from django.http import HttpRequest, JsonResponse
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.csrf import csrf_exempt

logger = logging.getLogger(__name__)


def _memoria_mb() -> float | None:
    try:
        import resource

        usage = resource.getrusage(resource.RUSAGE_SELF)
        # Linux: ru_maxrss em KB; macOS em bytes
        rss = usage.ru_maxrss
        if rss > 10_000_000:
            return round(rss / (1024 * 1024), 1)
        return round(rss / 1024, 1)
    except Exception:
        return None


def _checar_banco_e_cache() -> tuple[dict[str, Any], int]:
    """Verifica conectividade do banco e do cache sem vazar tracebacks ou detalhes sensíveis."""
    db_ok = False
    db_ms: float | None = None
    t0 = time.monotonic()
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        db_ms = round((time.monotonic() - t0) * 1000, 1)
        db_ok = True
    except Exception:
        logger.exception("Healthcheck: falha ao verificar banco de dados")

    cache_ok = False
    cache_ms: float | None = None
    t1 = time.monotonic()
    try:
        probe_key = "_health_probe"
        cache.set(probe_key, "1", 10)
        cache_ok = cache.get(probe_key) == "1"
        cache_ms = round((time.monotonic() - t1) * 1000, 1)
    except Exception:
        logger.exception("Healthcheck: falha ao verificar cache")

    saudavel = db_ok and cache_ok
    payload: dict[str, Any] = {
        "status": "ok" if saudavel else "degraded",
        "database": "up" if db_ok else "down",
        "cache": "up" if cache_ok else "down",
    }
    if db_ms is not None:
        payload["db_latency_ms"] = db_ms
    if cache_ms is not None:
        payload["cache_latency_ms"] = cache_ms

    return payload, (200 if saudavel else 503)


def _autorizar_metrics(request: HttpRequest) -> JsonResponse | None:
    """Protege /metrics/ exigindo METRICS_TOKEN interno ou Platform Admin / superusuário."""
    token_configurado = (getattr(settings, "METRICS_TOKEN", "") or "").strip()
    if token_configurado:
        header_token = (request.headers.get("X-Metrics-Token") or "").strip()
        auth_header = (request.headers.get("Authorization") or "").strip()
        bearer_token = (
            auth_header[7:].strip() if auth_header.lower().startswith("bearer ") else ""
        )
        candidato = header_token or bearer_token
        if candidato and hmac.compare_digest(candidato, token_configurado):
            return None

    user = getattr(request, "user", None)
    if not (user and getattr(user, "is_authenticated", False)):
        try:
            from rest_framework_simplejwt.authentication import JWTAuthentication

            auth_result = JWTAuthentication().authenticate(request)
            if auth_result is not None:
                user = auth_result[0]
        except Exception:
            user = None

    if not (user and getattr(user, "is_authenticated", False)):
        return JsonResponse(
            {"detail": "Autenticação necessária para acessar métricas."},
            status=401,
        )

    from tenants.platform_permissions import eh_platform_admin

    if getattr(user, "is_superuser", False) or eh_platform_admin(user):
        return None

    return JsonResponse(
        {"detail": "Acesso restrito à administração da plataforma."},
        status=403,
    )


class HealthView(View):
    """Liveness: processo HTTP responde (sem banco)."""

    def get(self, request: HttpRequest) -> JsonResponse:
        payload: dict[str, Any] = {
            "status": "ok",
            "service": os.environ.get("RAILWAY_SERVICE_NAME")
            or getattr(settings, "SITE_BRAND", "fhub"),
        }
        return JsonResponse(payload)


class ApiHealthView(View):
    """Healthcheck completo (/api/health/): valida banco de dados e cache sem vazar erros internos."""

    def get(self, request: HttpRequest) -> JsonResponse:
        payload, status_code = _checar_banco_e_cache()
        return JsonResponse(payload, status=status_code)


class ReadyView(View):
    """Readiness (/ready/): valida PostgreSQL e cache (200 saudável / 503 degradado)."""

    def get(self, request: HttpRequest) -> JsonResponse:
        payload, status_code = _checar_banco_e_cache()
        return JsonResponse(payload, status=status_code)


class MetricsView(View):
    """Métricas operacionais internas — protegido por Platform Admin / superusuário ou METRICS_TOKEN."""

    def get(self, request: HttpRequest) -> JsonResponse:
        bloqueio = _autorizar_metrics(request)
        if bloqueio is not None:
            return bloqueio

        pap_queue_pending = 0
        pap_queue_running = 0
        webhook_queue_pending = 0
        webhook_queue_running = 0
        try:
            from crm_app.pap_job_fila import PapJobFila

            pap_queue_pending = PapJobFila.objects.filter(status=PapJobFila.STATUS_PENDENTE).count()
            pap_queue_running = PapJobFila.objects.filter(status=PapJobFila.STATUS_PROCESSANDO).count()
        except Exception:
            pass
        try:
            from crm_app.whatsapp_webhook_fila import WhatsappWebhookFila

            webhook_queue_pending = WhatsappWebhookFila.objects.filter(
                status=WhatsappWebhookFila.STATUS_PENDENTE
            ).count()
            webhook_queue_running = WhatsappWebhookFila.objects.filter(
                status=WhatsappWebhookFila.STATUS_PROCESSANDO
            ).count()
        except Exception:
            pass

        cache_ok = False
        try:
            probe_key = "_metrics_probe"
            cache.set(probe_key, "1", 10)
            cache_ok = cache.get(probe_key) == "1"
        except Exception:
            cache_ok = False

        worker_mode = "web"
        if getattr(settings, "PAP_WORKER_MODE", False):
            worker_mode = "pap"
        elif getattr(settings, "WHATSAPP_WORKER_MODE", False):
            worker_mode = "webhook"
        elif getattr(settings, "RUN_SCHEDULER", False):
            worker_mode = "scheduler"

        return JsonResponse(
            {
                "status": "ok",
                "worker_mode": worker_mode,
                "pap_dedicated_worker": getattr(settings, "PAP_USE_DEDICATED_WORKER", False),
                "whatsapp_dedicated_worker": getattr(settings, "WHATSAPP_USE_DEDICATED_WORKER", False),
                "pap_queue_pending": pap_queue_pending,
                "pap_queue_running": pap_queue_running,
                "webhook_queue_pending": webhook_queue_pending,
                "webhook_queue_running": webhook_queue_running,
                "cache_ok": cache_ok,
                "memory_mb": _memoria_mb(),
                "gunicorn_workers": int(getattr(settings, "GUNICORN_WORKERS", 1)),
                "pid": os.getpid(),
            }
        )


@method_decorator(csrf_exempt, name='dispatch')
class ManutencaoView(View):
    """Endpoint de manutenção para rodar management commands no servidor.
    Protegido pelo SECRET_KEY via header X-Manutencao-Token.
    """

    def post(self, request: HttpRequest) -> JsonResponse:
        token_esperado = settings.SECRET_KEY
        token_recebido = request.headers.get('X-Manutencao-Token', '')
        if not token_recebido or not hmac.compare_digest(token_recebido, token_esperado):
            return JsonResponse({'error': 'Forbidden'}, status=403)

        comando = request.POST.get('comando') or ''
        comandos_permitidos = ['corrigir_tipo_venda_pap']
        if comando not in comandos_permitidos:
            return JsonResponse(
                {'error': f'Comando não permitido. Permitidos: {comandos_permitidos}'},
                status=400
            )

        try:
            from django.core.management import call_command
            buf = io.StringIO()
            call_command(comando, stdout=buf, stderr=buf)
            output = buf.getvalue()
            return JsonResponse({'success': True, 'output': output})
        except Exception:
            logger.exception("Erro ao executar comando de manutenção: %s", comando)
            return JsonResponse({'success': False, 'error': 'Falha interna ao executar comando.'}, status=500)
