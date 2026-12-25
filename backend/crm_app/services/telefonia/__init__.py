"""Camada plugável de telefonia multi-provedor (Sonax, Zenvia, Twilio)."""

from crm_app.services.telefonia.registry import (
    resolver_adaptador_empresa,
    resolver_provedor_empresa,
)

__all__ = ["resolver_adaptador_empresa", "resolver_provedor_empresa"]
