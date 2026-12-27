"""Feature flag do fluxo Vender do assistente. Desligada por padrão."""

from __future__ import annotations

from typing import Any

from django.conf import settings


def _tenants_piloto() -> list[str]:
    bruto = getattr(settings, 'ASSISTENTE_VENDER_TENANTS', []) or []
    if isinstance(bruto, str):
        return [item.strip() for item in bruto.split(',') if item.strip()]
    return [str(item).strip() for item in bruto if str(item).strip()]


def vender_habilitado(empresa: Any) -> bool:
    """Liga o Vender só com a flag global e, se houver lista, com o slug piloto."""
    if not bool(getattr(settings, 'ASSISTENTE_VENDER_ENABLED', False)):
        return False
    if empresa is None:
        return False
    piloto = _tenants_piloto()
    if not piloto:
        return True
    return str(getattr(empresa, 'slug', '') or '') in piloto


def executor_vender_disponivel() -> bool:
    """2C-1 ainda não pluga o executor Playwright real."""
    return False


def _tenants_consultas_pap() -> list[str]:
    bruto = getattr(settings, 'ASSISTENTE_CONSULTAS_PAP_TENANTS', []) or []
    if isinstance(bruto, str):
        return [item.strip() for item in bruto.split(',') if item.strip()]
    return [str(item).strip() for item in bruto if str(item).strip()]


def consultas_pap_habilitadas(empresa: Any) -> bool:
    """Liga as consultas PAP só com a flag e, se houver lista, com o slug piloto."""
    if not bool(getattr(settings, 'ASSISTENTE_CONSULTAS_PAP_ENABLED', False)):
        return False
    if empresa is None:
        return False
    piloto = _tenants_consultas_pap()
    if not piloto:
        return True
    return str(getattr(empresa, 'slug', '') or '') in piloto
