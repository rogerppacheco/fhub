"""Endpoints Twilio: token WebRTC, início, TwiML e webhooks de status/gravação."""
from __future__ import annotations

import logging
import uuid

from django.http import HttpRequest, HttpResponse
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from crm_app.auditoria_ligacoes_api import (
    _auditoria_grupos,
    _baixar_gravacao_segura,
    _is_member,
    _upload_bytes_to_r2,
)
from crm_app.models import AuditoriaLigacao, Venda
from crm_app.services.telefonia.phones import e164_autorizado, para_e164_br
from crm_app.services.telefonia.request_empresa import empresa_da_request, empresa_id_da_request
from crm_app.services.telefonia.twilio_voice_service import (
    apagar_gravacao_twilio,
    config_twilio_empresa,
    credenciais_download,
    emitir_access_token,
    gerar_twiml_dial,
    mapear_status,
    resolver_config_webhook,
    url_gravacao_mp3,
    validar_assinatura_twilio,
)
from tenants.models import Empresa
from tenants.utils import tenant_context

logger = logging.getLogger(__name__)

_MSG_DIVERGENCIA_TENANT = "Divergência de tenant no webhook."


def _resposta_webhook_erro(http_status: int, detail: str):
    return Response({"detail": detail}, status=http_status)


def _ligacao_id_do_webhook(params: dict):
    bruto = params.get("fhubLigacaoId")
    if bruto is None or str(bruto).strip() == "":
        bruto = params.get("ligacao_id")
    return bruto


def _validar_pertinencia_ligacao_webhook(empresa_id, call_sid, ligacao_id):
    """Recusa com 403 se CallSid ou fhubLigacaoId pertencerem a outro tenant.

    Deve rodar somente depois do HMAC. Registro inexistente em todos os tenants
    não é divergência: o handler preserva 404 ou 200 conforme o endpoint.
    """
    ligacao_id_int = None
    if ligacao_id is not None and str(ligacao_id).strip() != "":
        texto = str(ligacao_id).strip()
        if not texto.isdigit():
            return _resposta_webhook_erro(403, _MSG_DIVERGENCIA_TENANT)
        ligacao_id_int = int(texto)
        if ligacao_id_int <= 0:
            return _resposta_webhook_erro(403, _MSG_DIVERGENCIA_TENANT)

    try:
        empresa_id = int(empresa_id)
    except (TypeError, ValueError):
        return _resposta_webhook_erro(403, _MSG_DIVERGENCIA_TENANT)

    ids_por_call = set()
    sid = str(call_sid or "").strip()
    if sid:
        rows_call = list(
            AuditoriaLigacao.all_objects.filter(provider_call_id=sid).values_list("id", "empresa_id")
        )
        for pk, emp in rows_call:
            ids_por_call.add(int(pk))
            if int(emp) != empresa_id:
                return _resposta_webhook_erro(403, _MSG_DIVERGENCIA_TENANT)

    if ligacao_id_int is not None:
        row_lig = (
            AuditoriaLigacao.all_objects.filter(pk=ligacao_id_int)
            .values_list("id", "empresa_id")
            .first()
        )
        if row_lig is not None:
            pk_lig, emp_lig = row_lig
            if int(emp_lig) != empresa_id:
                return _resposta_webhook_erro(403, _MSG_DIVERGENCIA_TENANT)
            if ids_por_call and int(pk_lig) not in ids_por_call:
                return _resposta_webhook_erro(403, _MSG_DIVERGENCIA_TENANT)
    return None


class TwilioTokenView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request: HttpRequest):
        if not _is_member(request.user, _auditoria_grupos()):
            return Response({"detail": "Permissão negada."}, status=status.HTTP_403_FORBIDDEN)
        empresa_id = empresa_id_da_request(request)
        if not empresa_id:
            return Response({"detail": "Empresa não identificada."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            cfg = config_twilio_empresa(empresa_id)
            payload = emitir_access_token(cfg, empresa_id=empresa_id, user_id=request.user.id)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(payload)


class TwilioIniciarView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request: HttpRequest):
        if not _is_member(request.user, _auditoria_grupos()):
            return Response({"detail": "Permissão negada."}, status=status.HTTP_403_FORBIDDEN)

        from crm_app.services.escopo_operadora import filtrar_vendas_por_operadora

        empresa = empresa_da_request(request)
        if empresa is None:
            return Response({"detail": "Empresa não identificada."}, status=status.HTTP_400_BAD_REQUEST)

        venda_id = request.data.get("venda_id")
        try:
            venda_id = int(venda_id)
        except (TypeError, ValueError):
            return Response({"detail": "venda_id inválido."}, status=status.HTTP_400_BAD_REQUEST)

        venda = filtrar_vendas_por_operadora(
            Venda.objects.filter(id=venda_id, ativo=True),
            request.user,
        ).first()
        if not venda or int(venda.empresa_id) != int(empresa.id):
            return Response({"detail": "Venda não encontrada."}, status=status.HTTP_404_NOT_FOUND)

        destino = request.data.get("destination_number") or request.data.get("destino") or venda.telefone1 or venda.telefone2
        try:
            to_e164 = para_e164_br(destino)
            cfg = config_twilio_empresa(empresa.id)
            caller = e164_autorizado(cfg.caller_id_e164) if cfg.caller_id_e164 else ""
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        ligacao = AuditoriaLigacao.objects.create(
            empresa_id=venda.empresa_id,
            venda=venda,
            auditor=request.user,
            provedor="TWILIO",
            status="INICIADA",
            provider_call_id=f"pending_{uuid.uuid4().hex}",
            numero_origem=caller or None,
            numero_destino=to_e164,
            payload_inicio={"provider": "twilio", "to_e164": to_e164},
        )
        return Response(
            {
                "ligacao_id": ligacao.id,
                "to_e164": to_e164,
                "caller_id": caller,
            },
            status=status.HTTP_201_CREATED,
        )


def _gate_webhook(request: HttpRequest):
    cfg, status_resolucao, motivo_resolucao = resolver_config_webhook(request)
    if cfg is None or not cfg.twilio_auth_token:
        return None, _resposta_webhook_erro(
            status_resolucao or 503,
            motivo_resolucao or "Webhook Twilio desabilitado: configuração ausente.",
        )
    ok, http_status, motivo = validar_assinatura_twilio(request, cfg)
    if not ok:
        logger.warning("Webhook Twilio recusado. path=%s motivo=%s", getattr(request, "path", ""), motivo)
        return None, _resposta_webhook_erro(http_status or 403, motivo)
    return cfg, None


def _params(request: HttpRequest) -> dict:
    data = {}
    source = request.POST if request.method == "POST" else request.GET
    for key in source:
        data[str(key)] = source.get(key)
    if hasattr(request, "data") and isinstance(getattr(request, "data", None), dict):
        for key, value in request.data.items():
            data.setdefault(str(key), value)
    return data


class TwilioTwimlView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request: HttpRequest):
        cfg, erro = _gate_webhook(request)
        if erro:
            return erro
        params = _params(request)
        ligacao_bruta = _ligacao_id_do_webhook(params)
        call_sid = str(params.get("CallSid") or "").strip()
        to_raw = params.get("To") or params.get("to") or ""
        if not cfg.empresa_id:
            return _resposta_webhook_erro(503, "Empresa do webhook Twilio não resolvida.")
        erro_tenant = _validar_pertinencia_ligacao_webhook(cfg.empresa_id, call_sid, ligacao_bruta)
        if erro_tenant:
            return erro_tenant
        ligacao_id = ligacao_bruta
        try:
            ligacao_id = int(ligacao_id)
        except (TypeError, ValueError):
            return Response({"detail": "ligacao_id ausente."}, status=status.HTTP_400_BAD_REQUEST)

        empresa = Empresa.objects.filter(pk=cfg.empresa_id).first() if cfg.empresa_id else None
        if empresa is None:
            return _resposta_webhook_erro(503, "Empresa do webhook Twilio não resolvida.")

        with tenant_context(empresa):
            ligacao = AuditoriaLigacao.all_objects.filter(id=ligacao_id, empresa_id=empresa.id).first()
            if not ligacao:
                return Response({"detail": "Ligação não encontrada."}, status=status.HTTP_404_NOT_FOUND)
            try:
                destino = e164_autorizado(to_raw or ligacao.numero_destino or "")
                xml = gerar_twiml_dial(cfg=cfg, to_e164=destino, request=request)
            except ValueError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
            if call_sid:
                ligacao.provider_call_id = call_sid
                ligacao.save(update_fields=["provider_call_id", "atualizado_em"])
        return HttpResponse(xml, content_type="text/xml")


class TwilioStatusView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request: HttpRequest):
        cfg, erro = _gate_webhook(request)
        if erro:
            return erro
        params = _params(request)
        call_sid = str(params.get("CallSid") or "").strip()
        call_status = str(params.get("CallStatus") or "").strip()
        if not cfg.empresa_id:
            return _resposta_webhook_erro(503, "Empresa do webhook Twilio não resolvida.")
        erro_tenant = _validar_pertinencia_ligacao_webhook(
            cfg.empresa_id,
            call_sid,
            _ligacao_id_do_webhook(params),
        )
        if erro_tenant:
            return erro_tenant
        if not call_sid:
            return Response({"detail": "CallSid ausente."}, status=status.HTTP_400_BAD_REQUEST)

        empresa = Empresa.objects.filter(pk=cfg.empresa_id).first() if cfg.empresa_id else None
        if empresa is None:
            return _resposta_webhook_erro(503, "Empresa do webhook Twilio não resolvida.")

        with tenant_context(empresa):
            ligacao = AuditoriaLigacao.all_objects.filter(
                empresa_id=empresa.id,
                provider_call_id=call_sid,
                provedor="TWILIO",
            ).first()
            if not ligacao:
                return Response({"detail": "Ligação não encontrada."}, status=status.HTTP_404_NOT_FOUND)

            novo = mapear_status(call_status)
            update_fields = ["status_chamada_provedor", "atualizado_em"]
            ligacao.status_chamada_provedor = call_status[:80]
            dur = params.get("CallDuration") or params.get("Duration")
            if dur not in (None, ""):
                try:
                    ligacao.duracao_segundos = int(dur)
                    update_fields.append("duracao_segundos")
                except (TypeError, ValueError):
                    pass
            if ligacao.status != "ARQUIVADA":
                ligacao.status = novo
                update_fields.append("status")
            if novo in ("FINALIZADA", "ERRO") and not ligacao.finalizado_em:
                ligacao.finalizado_em = timezone.now()
                update_fields.append("finalizado_em")
            ligacao.save(update_fields=list(dict.fromkeys(update_fields)))
        return Response({"ok": True})


def processar_gravacao_twilio(*, empresa_id: int, payload: dict) -> None:
    from crm_app.services.telefonia.config_resolver import resolver_config_empresa

    cfg = resolver_config_empresa(empresa_id)
    empresa = Empresa.objects.filter(pk=empresa_id).first()
    if empresa is None:
        return
    recording_status = str(payload.get("RecordingStatus") or "").strip().lower()
    if recording_status != "completed":
        return
    call_sid = str(payload.get("CallSid") or "").strip()
    recording_sid = str(payload.get("RecordingSid") or "").strip()
    recording_url = str(payload.get("RecordingUrl") or "").strip()

    with tenant_context(empresa):
        ligacao = AuditoriaLigacao.all_objects.filter(
            empresa_id=empresa.id,
            provider_call_id=call_sid,
            provedor="TWILIO",
        ).first()
        if not ligacao:
            logger.warning("Gravação Twilio sem ligação. empresa_id=%s", empresa_id)
            return
        if ligacao.status == "ARQUIVADA" and ligacao.link_gravacao_onedrive:
            return

        media_url = url_gravacao_mp3(recording_url, dual_channel=bool(cfg.twilio_dual_channel))
        user, password = credenciais_download(cfg)
        data, _ctype = _baixar_gravacao_segura(media_url, auth=(user, password))
        _upload_bytes_to_r2(ligacao, data, ".mp3")
        if recording_sid:
            ligacao.provider_recording_id = recording_sid
            ligacao.link_gravacao_provedor = recording_url
            ligacao.save(update_fields=["provider_recording_id", "link_gravacao_provedor", "atualizado_em"])

        if cfg.twilio_apagar_apos_r2 and ligacao.status == "ARQUIVADA" and recording_sid:
            try:
                apagar_gravacao_twilio(cfg, recording_sid)
            except Exception:
                logger.warning("Falha ao apagar gravação Twilio após R2. ligacao_id=%s", ligacao.id)


class TwilioRecordingView(APIView):
    permission_classes = [permissions.AllowAny]
    authentication_classes = []

    def post(self, request: HttpRequest):
        cfg, erro = _gate_webhook(request)
        if erro:
            return erro
        params = _params(request)
        if not cfg.empresa_id:
            return _resposta_webhook_erro(503, "Empresa do webhook Twilio não resolvida.")
        erro_tenant = _validar_pertinencia_ligacao_webhook(
            cfg.empresa_id,
            params.get("CallSid"),
            _ligacao_id_do_webhook(params),
        )
        if erro_tenant:
            return erro_tenant
        if str(params.get("RecordingStatus") or "").strip().lower() != "completed":
            return Response({"ok": True, "ignored": True})

        empresa_id = cfg.empresa_id
        if not empresa_id:
            return _resposta_webhook_erro(503, "Empresa do webhook Twilio não resolvida.")

        from django.conf import settings

        async_on = bool(getattr(settings, "TWILIO_RECORDING_ASYNC", False))
        if async_on:
            from crm_app.tasks_celery import processar_gravacao_twilio_task

            processar_gravacao_twilio_task.delay(int(empresa_id), dict(params))
            return Response({"ok": True, "queued": True})

        try:
            processar_gravacao_twilio(empresa_id=int(empresa_id), payload=params)
        except Exception:
            logger.exception("Falha ao processar gravação Twilio. empresa_id=%s", empresa_id)
            return Response({"detail": "Falha ao arquivar gravação."}, status=status.HTTP_502_BAD_GATEWAY)
        return Response({"ok": True})
