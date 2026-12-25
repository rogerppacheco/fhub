"""Adaptador fino sobre o serviço Sonax já existente."""
from __future__ import annotations

from typing import Any, Dict, Optional

from crm_app.services.telefonia.base import TelefoniaAdapter
from crm_app.sonax_voice_service import SonaxVoiceService


class SonaxTelefoniaAdapter(TelefoniaAdapter):
    provider = "sonax"

    def __init__(self) -> None:
        self._svc = SonaxVoiceService()

    def suporta_webrtc(self) -> bool:
        return False

    def iniciar_chamada(self, **kwargs) -> Dict[str, Any]:
        return self._svc.click_to_call(
            destination_digits=kwargs["destination_digits"],
            ramal=kwargs["ramal"],
            var_tags=kwargs.get("var_tags"),
        )

    def baixar_gravacao(self, recording_id: str) -> Optional[bytes]:
        content, _ext = self._svc.download_recording(recording_id)
        return content
