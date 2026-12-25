"""Adaptador Twilio Voice / WebRTC."""
from __future__ import annotations

from typing import Any, Dict, Optional

from crm_app.services.telefonia.base import TelefoniaAdapter
from crm_app.services.telefonia.config_resolver import TelefoniaResolvida
from crm_app.services.telefonia.twilio_voice_service import emitir_access_token


class TwilioTelefoniaAdapter(TelefoniaAdapter):
    provider = "twilio"

    def __init__(self, config: TelefoniaResolvida) -> None:
        self.config = config

    def suporta_webrtc(self) -> bool:
        return True

    def iniciar_chamada(self, **kwargs) -> Dict[str, Any]:
        raise ValueError(
            "Twilio usa o discador WebRTC. Chame POST /api/crm/auditoria/ligacoes/twilio/iniciar/."
        )

    def emitir_token_webrtc(self, **kwargs) -> Dict[str, Any]:
        return emitir_access_token(
            self.config,
            empresa_id=int(kwargs["empresa_id"]),
            user_id=int(kwargs["user_id"]),
        )

    def processar_webhook_status(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        return {"ok": True, "call_sid": payload.get("CallSid")}

    def processar_webhook_gravacao(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        return {"ok": True, "recording_sid": payload.get("RecordingSid")}

    def baixar_gravacao(self, recording_id: str) -> Optional[bytes]:
        return None
