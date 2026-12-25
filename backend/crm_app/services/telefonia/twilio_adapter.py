"""Adaptador Twilio Voice (preenchido no commit de webhooks/WebRTC)."""
from __future__ import annotations

from typing import Any, Dict

from crm_app.services.telefonia.base import TelefoniaAdapter
from crm_app.services.telefonia.config_resolver import TelefoniaResolvida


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
