"""Resolve o adaptador de telefonia ativo da empresa."""
from __future__ import annotations

from typing import Optional

from crm_app.services.telefonia.base import TelefoniaAdapter
from crm_app.services.telefonia.config_resolver import TelefoniaResolvida, resolver_config_empresa
from crm_app.services.telefonia.desativado_adapter import DesativadoTelefoniaAdapter
from crm_app.services.telefonia.sonax_adapter import SonaxTelefoniaAdapter
from crm_app.services.telefonia.twilio_adapter import TwilioTelefoniaAdapter
from crm_app.services.telefonia.zenvia_adapter import ZenviaTelefoniaAdapter


def resolver_provedor_empresa(empresa_id: Optional[int]) -> str:
    return resolver_config_empresa(empresa_id).provedor


def resolver_adaptador_empresa(empresa_id: Optional[int]) -> TelefoniaAdapter:
    cfg: TelefoniaResolvida = resolver_config_empresa(empresa_id)
    if not cfg.ativo or cfg.provedor == "desativado":
        return DesativadoTelefoniaAdapter()
    if cfg.provedor == "twilio":
        return TwilioTelefoniaAdapter(cfg)
    if cfg.provedor == "zenvia":
        return ZenviaTelefoniaAdapter()
    return SonaxTelefoniaAdapter()
