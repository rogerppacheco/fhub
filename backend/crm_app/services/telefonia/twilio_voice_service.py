"""Serviço Twilio Voice: token JWT, TwiML, assinatura de webhook e gravação."""
from __future__ import annotations

import logging
from typing import Any, Dict, Optional, Tuple
from urllib.parse import urljoin

from django.conf import settings
from django.http import HttpRequest

from crm_app.services.telefonia.config_resolver import (
    TWILIO_EDGES_PERMITIDOS,
    TelefoniaResolvida,
    resolver_config_empresa,
)
from crm_app.services.telefonia.phones import e164_autorizado

logger = logging.getLogger(__name__)

STATUS_MAP = {
    "queued": "INICIADA",
    "initiated": "INICIADA",
    "ringing": "CHAMANDO",
    "in-progress": "EM_ANDAMENTO",
    "completed": "FINALIZADA",
    "busy": "ERRO",
    "no-answer": "ERRO",
    "failed": "ERRO",
    "canceled": "ERRO",
}


def ttl_token() -> int:
    raw = int(getattr(settings, "TWILIO_TOKEN_TTL_SECONDS", 3600) or 3600)
    return max(60, min(raw, 3600))


def edge_permitido(edge: str) -> str:
    value = str(edge or "sao-paulo").strip().lower()
    if value not in TWILIO_EDGES_PERMITIDOS:
        return "sao-paulo"
    return value


def emitir_access_token(cfg: TelefoniaResolvida, *, empresa_id: int, user_id: int) -> Dict[str, Any]:
    from twilio.jwt.access_token import AccessToken
    from twilio.jwt.access_token.grants import VoiceGrant

    if not cfg.twilio_account_sid or not cfg.twilio_api_key_sid or not cfg.twilio_api_key_secret:
        raise ValueError("Twilio não configurado para emitir token WebRTC.")
    if not cfg.twilio_twiml_app_sid:
        raise ValueError("TwiML App SID ausente.")

    identity = f"fhub_emp{int(empresa_id)}_usr{int(user_id)}"
    ttl = ttl_token()
    token = AccessToken(
        cfg.twilio_account_sid,
        cfg.twilio_api_key_sid,
        cfg.twilio_api_key_secret,
        identity=identity,
        ttl=ttl,
    )
    grant = VoiceGrant(
        outgoing_application_sid=cfg.twilio_twiml_app_sid,
        incoming_allow=False,
    )
    token.add_grant(grant)
    jwt = token.to_jwt()
    if isinstance(jwt, bytes):
        jwt = jwt.decode("utf-8")
    return {
        "token": jwt,
        "identity": identity,
        "edge": edge_permitido(cfg.twilio_edge),
        "expires_in": ttl,
        "provider": "twilio",
        "empresa_id": int(empresa_id),
    }


def url_publica_webhook(request: HttpRequest) -> str:
    base = str(getattr(settings, "TWILIO_PUBLIC_WEBHOOK_BASE_URL", "") or "").strip().rstrip("/")
    path = request.get_full_path()
    if base:
        if not base.lower().startswith("https://"):
            base = "https://" + base.split("://", 1)[-1]
        return f"{base}{path}"

    host = request.get_host()
    allowed = [h.lower() for h in getattr(settings, "ALLOWED_HOSTS", [])]
    host_only = host.split(":")[0].lower()
    permitido = False
    for item in allowed:
        if item == "*":
            permitido = True
            break
        if item.startswith(".") and (host_only.endswith(item) or host_only == item[1:]):
            permitido = True
            break
        if host_only == item:
            permitido = True
            break
    if not permitido:
        raise ValueError("Host do webhook Twilio não autorizado.")
    return f"https://{host}{path}"


def _params_do_request(request: HttpRequest) -> Dict[str, str]:
    params: Dict[str, str] = {}
    source = request.POST if request.method == "POST" else request.GET
    for key in source:
        params[str(key)] = str(source.get(key))
    return params


def validar_assinatura_twilio(request: HttpRequest, cfg: TelefoniaResolvida) -> Tuple[bool, Optional[int], str]:
    """Retorna (ok, http_status_se_falha, motivo). Fail-closed."""
    if cfg is None or not cfg.twilio_auth_token:
        return False, 503, "Webhook Twilio desabilitado: Auth Token não configurado."
    signature = str(request.headers.get("X-Twilio-Signature") or request.META.get("HTTP_X_TWILIO_SIGNATURE") or "").strip()
    if not signature:
        return False, 403, "Assinatura Twilio ausente."
    try:
        url = url_publica_webhook(request)
    except ValueError:
        return False, 403, "URL pública do webhook inválida."
    from twilio.request_validator import RequestValidator

    validator = RequestValidator(cfg.twilio_auth_token)
    if not validator.validate(url, _params_do_request(request), signature):
        return False, 403, "Assinatura Twilio inválida."
    return True, None, ""


def _empresa_id_int(valor) -> Optional[int]:
    try:
        numero = int(str(valor or "").strip())
    except (TypeError, ValueError):
        return None
    return numero if numero > 0 else None


def resolver_config_webhook(request: HttpRequest):
    """Resolve a empresa do webhook sem fallback silencioso para a matriz.

    Retorna ``(cfg, None, "")`` em sucesso ou ``(None, http_status, motivo)``.
    Ambiguidade entre empresas recusa com 403. Configuração ausente permanece 503.
    """
    from crm_app.models import AuditoriaLigacao, EmpresaTelefoniaConfig

    params = _params_do_request(request)
    account_sid = (params.get("AccountSid") or "").strip()
    if not account_sid:
        return None, 403, "AccountSid ausente."

    empresa_id = _empresa_id_int(request.GET.get("emp") or request.GET.get("empresa_id"))
    if empresa_id is None:
        empresa_id = _empresa_id_int(params.get("fhubEmpresaId") or params.get("empresa_id"))

    call_sid = (params.get("CallSid") or "").strip()
    if empresa_id is None and call_sid and not call_sid.startswith("pending_"):
        empresas = set(
            AuditoriaLigacao.all_objects.filter(
                provider_call_id=call_sid,
                provedor="TWILIO",
            ).values_list("empresa_id", flat=True)
        )
        if len(empresas) > 1:
            return None, 403, "Webhook Twilio ambíguo entre empresas."
        if len(empresas) == 1:
            empresa_id = next(iter(empresas))

    ligacao_id = _empresa_id_int(params.get("fhubLigacaoId") or params.get("ligacao_id"))
    if empresa_id is None and ligacao_id:
        ligacao = AuditoriaLigacao.all_objects.filter(id=ligacao_id, provedor="TWILIO").first()
        if ligacao is not None:
            empresa_id = ligacao.empresa_id

    if empresa_id is None:
        matches = list(
            EmpresaTelefoniaConfig.all_objects.filter(
                twilio_account_sid=account_sid,
                ativo=True,
                provedor="twilio",
            ).values_list("empresa_id", flat=True)
        )
        if len(matches) > 1:
            return None, 403, "Webhook Twilio ambíguo entre empresas."
        if len(matches) == 1:
            empresa_id = matches[0]
        else:
            return None, 503, "Webhook Twilio desabilitado: configuração ausente."

    cfg_model = EmpresaTelefoniaConfig.all_objects.filter(empresa_id=empresa_id).first()
    if cfg_model is None or not cfg_model.ativo or cfg_model.provedor != "twilio":
        return None, 503, "Webhook Twilio desabilitado: configuração ausente."
    if (cfg_model.twilio_account_sid or "").strip() != account_sid:
        return None, 403, "AccountSid não confere com a empresa do webhook."

    cfg = resolver_config_empresa(empresa_id)
    if cfg is None or not cfg.twilio_auth_token:
        return None, 503, "Webhook Twilio desabilitado: Auth Token não configurado."
    cfg.empresa_id = empresa_id
    return cfg, None, ""


def callback_base(request: HttpRequest) -> str:
    base = str(getattr(settings, "TWILIO_PUBLIC_WEBHOOK_BASE_URL", "") or "").strip().rstrip("/")
    if base:
        if not base.lower().startswith("https://"):
            base = "https://" + base.split("://", 1)[-1]
        return base
    return url_publica_webhook(request).split(request.path)[0].rstrip("/")


def gerar_twiml_dial(
    *,
    cfg: TelefoniaResolvida,
    to_e164: str,
    request: HttpRequest,
) -> str:
    from twilio.twiml.voice_response import Dial, VoiceResponse

    destino = e164_autorizado(to_e164)
    caller = e164_autorizado(cfg.caller_id_e164) if cfg.caller_id_e164 else ""
    if not caller:
        raise ValueError("Caller ID E.164 não configurado.")

    base = callback_base(request)
    sufixo_emp = f"?emp={int(cfg.empresa_id)}" if cfg.empresa_id else ""
    recording_cb = urljoin(base + "/", "api/crm/auditoria/ligacoes/twilio/recording/") + sufixo_emp
    status_cb = urljoin(base + "/", "api/crm/auditoria/ligacoes/twilio/status/") + sufixo_emp
    record = "record-from-answer-dual" if cfg.twilio_dual_channel else "record-from-answer"

    response = VoiceResponse()
    dial = Dial(
        caller_id=caller,
        record=record,
        recording_status_callback=recording_cb,
        recording_status_callback_event="completed",
        timeout=30,
    )
    dial.number(
        destino,
        status_callback=status_cb,
        status_callback_event="initiated ringing answered completed",
    )
    response.append(dial)
    return str(response)


def mapear_status(call_status: str) -> str:
    return STATUS_MAP.get(str(call_status or "").strip().lower(), "PROCESSANDO")


def credenciais_download(cfg: TelefoniaResolvida) -> Tuple[str, str]:
    if cfg.twilio_api_key_sid and cfg.twilio_api_key_secret:
        return cfg.twilio_api_key_sid, cfg.twilio_api_key_secret
    if cfg.twilio_account_sid and cfg.twilio_auth_token:
        return cfg.twilio_account_sid, cfg.twilio_auth_token
    raise ValueError("Credenciais Twilio ausentes para baixar gravação.")


def url_gravacao_mp3(recording_url: str, *, dual_channel: bool) -> str:
    url = str(recording_url or "").strip()
    if not url:
        raise ValueError("RecordingUrl ausente.")
    if not url.lower().endswith(".mp3"):
        url = url + ".mp3"
    if dual_channel and "RequestedChannels=" not in url:
        sep = "&" if "?" in url else "?"
        url = f"{url}{sep}RequestedChannels=2"
    return url


def apagar_gravacao_twilio(cfg: TelefoniaResolvida, recording_sid: str) -> None:
    import requests

    sid = cfg.twilio_account_sid
    rec = str(recording_sid or "").strip()
    if not sid or not rec:
        return
    user, password = credenciais_download(cfg)
    url = f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Recordings/{rec}.json"
    requests.delete(url, auth=(user, password), timeout=20)


def provisionar_subconta_twilio(empresa, friendly_name: str) -> Dict[str, Any]:
    """Cria subconta Twilio. Uso futuro; testes devem mockar o Client."""
    from twilio.rest import Client

    master_sid = str(getattr(settings, "TWILIO_ACCOUNT_SID", "") or "").strip()
    master_token = str(getattr(settings, "TWILIO_AUTH_TOKEN", "") or "").strip()
    if not master_sid or not master_token:
        raise ValueError("Conta mestre Twilio não configurada para provisionar subconta.")
    client = Client(master_sid, master_token)
    account = client.api.accounts.create(friendly_name=str(friendly_name or empresa.nome)[:64])
    return {
        "empresa_id": getattr(empresa, "id", None),
        "subaccount_sid": getattr(account, "sid", None),
        "friendly_name": getattr(account, "friendly_name", friendly_name),
        "status": getattr(account, "status", None),
    }


def config_twilio_empresa(empresa_id: Optional[int]) -> TelefoniaResolvida:
    cfg = resolver_config_empresa(empresa_id)
    if cfg.provedor != "twilio" or not cfg.ativo:
        raise ValueError("Twilio não está ativo para esta empresa.")
    return cfg
