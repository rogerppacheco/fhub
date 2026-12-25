"""Resolve a configuração de telefonia da empresa sem vazar credencial entre tenants."""
from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from django.conf import settings

from crm_app.services.telefonia.crypto import decrypt_secret


TWILIO_EDGES_PERMITIDOS = (
    "sao-paulo",
    "ashburn",
    "umatilla",
    "dublin",
    "frankfurt",
    "singapore",
    "tokyo",
    "sydney",
    "roaming",
)


@dataclass
class TelefoniaResolvida:
    provedor: str
    ativo: bool
    empresa_id: Optional[int]
    caller_id_e164: str = ""
    twilio_account_sid: str = ""
    twilio_api_key_sid: str = ""
    twilio_api_key_secret: str = ""
    twilio_auth_token: str = ""
    twilio_twiml_app_sid: str = ""
    twilio_edge: str = "sao-paulo"
    twilio_dual_channel: bool = True
    twilio_apagar_apos_r2: bool = False
    fonte: str = "global"


def _env_fallback_habilitado() -> bool:
    return bool(getattr(settings, "TELEFONIA_ALLOW_ENV_FALLBACK", False))


def _fallback_global_sonax_zenvia() -> str:
    p = str(getattr(settings, "AUDITORIA_VOICE_PROVIDER", "sonax") or "sonax").strip().lower()
    if p in ("sonax", "zenvia", "desativado"):
        return p if p != "desativado" else "desativado"
    sonax_ok = bool(
        str(getattr(settings, "SONAX_CLICK2CALL_TOKEN", "") or "").strip()
        or str(getattr(settings, "SONAX_INTEGRATION_TOKEN", "") or "").strip()
    )
    if sonax_ok:
        return "sonax"
    if str(getattr(settings, "ZENVIA_VOICE_DEFAULT_SOURCE_NUMBER", "") or "").strip():
        return "zenvia"
    return "sonax"


def _twilio_env() -> dict:
    if not _env_fallback_habilitado():
        return {}
    return {
        "twilio_account_sid": str(getattr(settings, "TWILIO_ACCOUNT_SID", "") or "").strip(),
        "twilio_auth_token": str(getattr(settings, "TWILIO_AUTH_TOKEN", "") or "").strip(),
        "twilio_api_key_sid": str(getattr(settings, "TWILIO_API_KEY_SID", "") or "").strip(),
        "twilio_api_key_secret": str(getattr(settings, "TWILIO_API_KEY_SECRET", "") or "").strip(),
        "twilio_twiml_app_sid": str(getattr(settings, "TWILIO_TWIML_APP_SID", "") or "").strip(),
        "caller_id_e164": str(getattr(settings, "TWILIO_CALLER_ID", "") or "").strip(),
        "twilio_edge": str(getattr(settings, "TWILIO_EDGE", "sao-paulo") or "sao-paulo").strip(),
    }


def resolver_config_empresa(empresa_id: Optional[int]) -> TelefoniaResolvida:
    from crm_app.models import EmpresaTelefoniaConfig

    cfg = None
    if empresa_id:
        cfg = EmpresaTelefoniaConfig.all_objects.filter(empresa_id=empresa_id).first()

    if cfg is not None:
        provedor = (cfg.provedor or "desativado").strip().lower()
        if not cfg.ativo or provedor == "desativado":
            return TelefoniaResolvida(
                provedor="desativado",
                ativo=False,
                empresa_id=empresa_id,
                fonte="tenant",
            )
        env = _twilio_env() if provedor == "twilio" else {}
        auth = decrypt_secret(cfg.twilio_auth_token_enc) or env.get("twilio_auth_token", "")
        secret = decrypt_secret(cfg.twilio_api_key_secret_enc) or env.get("twilio_api_key_secret", "")
        edge = (cfg.twilio_edge or env.get("twilio_edge") or "sao-paulo").strip().lower()
        if edge not in TWILIO_EDGES_PERMITIDOS:
            edge = "sao-paulo"
        return TelefoniaResolvida(
            provedor=provedor,
            ativo=True,
            empresa_id=empresa_id,
            caller_id_e164=(cfg.caller_id_e164 or env.get("caller_id_e164") or "").strip(),
            twilio_account_sid=(cfg.twilio_account_sid or env.get("twilio_account_sid") or "").strip(),
            twilio_api_key_sid=(cfg.twilio_api_key_sid or env.get("twilio_api_key_sid") or "").strip(),
            twilio_api_key_secret=secret,
            twilio_auth_token=auth,
            twilio_twiml_app_sid=(cfg.twilio_twiml_app_sid or env.get("twilio_twiml_app_sid") or "").strip(),
            twilio_edge=edge,
            twilio_dual_channel=bool(cfg.twilio_dual_channel),
            twilio_apagar_apos_r2=bool(cfg.twilio_apagar_apos_r2),
            fonte="tenant",
        )

    # Sem config do tenant: mantém o fallback global Sonax/Zenvia (compatível).
    # Twilio via env só entra se TELEFONIA_ALLOW_ENV_FALLBACK=True.
    env = _twilio_env()
    if env.get("twilio_account_sid") and env.get("twilio_api_key_sid") and env.get("twilio_twiml_app_sid"):
        edge = (env.get("twilio_edge") or "sao-paulo").strip().lower()
        if edge not in TWILIO_EDGES_PERMITIDOS:
            edge = "sao-paulo"
        return TelefoniaResolvida(
            provedor="twilio",
            ativo=True,
            empresa_id=empresa_id,
            caller_id_e164=env.get("caller_id_e164", ""),
            twilio_account_sid=env.get("twilio_account_sid", ""),
            twilio_api_key_sid=env.get("twilio_api_key_sid", ""),
            twilio_api_key_secret=env.get("twilio_api_key_secret", ""),
            twilio_auth_token=env.get("twilio_auth_token", ""),
            twilio_twiml_app_sid=env.get("twilio_twiml_app_sid", ""),
            twilio_edge=edge,
            fonte="env",
        )

    provedor = _fallback_global_sonax_zenvia()
    return TelefoniaResolvida(
        provedor=provedor,
        ativo=provedor != "desativado",
        empresa_id=empresa_id,
        fonte="global",
    )


def config_por_account_sid(account_sid: str) -> Optional[TelefoniaResolvida]:
    from crm_app.models import EmpresaTelefoniaConfig

    sid = str(account_sid or "").strip()
    if not sid:
        return None
    cfg = (
        EmpresaTelefoniaConfig.all_objects.filter(twilio_account_sid=sid, ativo=True, provedor="twilio")
        .order_by("id")
        .first()
    )
    if cfg:
        return resolver_config_empresa(cfg.empresa_id)
    env = _twilio_env()
    if env.get("twilio_account_sid") and env.get("twilio_account_sid") == sid:
        return resolver_config_empresa(None)
    return None
