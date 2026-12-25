"""Adaptador fino sobre o serviço Zenvia já existente."""
from __future__ import annotations

from typing import Any, Dict, Optional

from crm_app.services.telefonia.base import TelefoniaAdapter
from crm_app.zenvia_voice_service import ZenviaVoiceService


class ZenviaTelefoniaAdapter(TelefoniaAdapter):
    provider = "zenvia"

    def __init__(self) -> None:
        self._svc = ZenviaVoiceService()

    def suporta_webrtc(self) -> bool:
        return False

    def iniciar_chamada(self, **kwargs) -> Dict[str, Any]:
        return self._svc.create_call(
            source_number=kwargs.get("source_number") or "",
            destination_number=kwargs["destination_number"],
            record_audio=kwargs.get("record_audio", True),
            tags=kwargs.get("tags") or "",
            bina=kwargs.get("bina"),
        )

    def baixar_gravacao(self, recording_id: str) -> Optional[bytes]:
        self._svc.fetch_recording(recording_id)
        return None
