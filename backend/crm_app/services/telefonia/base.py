"""Contrato comum dos adaptadores de telefonia."""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Dict, Optional


class TelefoniaAdapter(ABC):
    provider: str = "desativado"

    @abstractmethod
    def suporta_webrtc(self) -> bool:
        raise NotImplementedError

    @abstractmethod
    def iniciar_chamada(self, **kwargs) -> Dict[str, Any]:
        raise NotImplementedError

    def emitir_token_webrtc(self, **kwargs) -> Dict[str, Any]:
        raise NotImplementedError("Este provedor não emite token WebRTC.")

    def processar_webhook_status(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        return {"ok": True}

    def processar_webhook_gravacao(self, payload: Dict[str, Any]) -> Dict[str, Any]:
        return {"ok": True}

    def baixar_gravacao(self, recording_id: str) -> Optional[bytes]:
        return None
