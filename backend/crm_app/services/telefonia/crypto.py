"""Criptografia Fernet para credenciais de telefonia por tenant.

Não existia helper de criptografia no Fhub. A chave vem de ``TELEFONIA_FERNET_KEY``.
Nunca registre o texto claro nem o token cifrado em logs.
"""
from __future__ import annotations

import logging

from cryptography.fernet import Fernet, InvalidToken
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured

logger = logging.getLogger(__name__)


def _fernet() -> Fernet:
    raw = str(getattr(settings, "TELEFONIA_FERNET_KEY", "") or "").strip()
    if not raw:
        raise ImproperlyConfigured(
            "TELEFONIA_FERNET_KEY ausente. Gere uma chave Fernet e configure a variável."
        )
    try:
        return Fernet(raw.encode("utf-8") if isinstance(raw, str) else raw)
    except Exception as exc:
        raise ImproperlyConfigured("TELEFONIA_FERNET_KEY inválida.") from exc


def encrypt_secret(plain: str) -> str:
    value = str(plain or "")
    if not value:
        return ""
    return _fernet().encrypt(value.encode("utf-8")).decode("utf-8")


def decrypt_secret(token: str) -> str:
    value = str(token or "")
    if not value:
        return ""
    try:
        return _fernet().decrypt(value.encode("utf-8")).decode("utf-8")
    except (InvalidToken, ImproperlyConfigured, ValueError):
        logger.warning("Falha ao descriptografar credencial de telefonia (valor omitido).")
        return ""
