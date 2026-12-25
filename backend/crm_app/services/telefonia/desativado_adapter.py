"""Adaptador quando a telefonia do tenant está desativada."""
from __future__ import annotations

from typing import Any, Dict

from crm_app.services.telefonia.base import TelefoniaAdapter


class DesativadoTelefoniaAdapter(TelefoniaAdapter):
    provider = "desativado"

    def suporta_webrtc(self) -> bool:
        return False

    def iniciar_chamada(self, **kwargs) -> Dict[str, Any]:
        raise ValueError("Telefonia não está configurada para esta empresa.")
