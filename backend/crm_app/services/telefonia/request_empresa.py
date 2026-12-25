"""Obtém a empresa da requisição sem vazar tenant."""
from __future__ import annotations

from typing import Optional

from tenants.utils import get_current_tenant


def empresa_da_request(request) -> Optional[object]:
    empresa = getattr(request, "empresa", None)
    if empresa is not None:
        return empresa
    empresa = get_current_tenant()
    if empresa is not None:
        return empresa
    user = getattr(request, "user", None)
    return getattr(user, "empresa", None) if user is not None else None


def empresa_id_da_request(request) -> Optional[int]:
    empresa = empresa_da_request(request)
    return int(empresa.id) if empresa is not None and getattr(empresa, "id", None) else None
