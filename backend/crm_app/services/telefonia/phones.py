"""Normalização de telefones brasileiros para E.164."""
from __future__ import annotations

import re


E164_BR_RE = re.compile(r"^\+55\d{10,11}$")


def para_e164_br(raw: str) -> str:
    digits = re.sub(r"\D", "", str(raw or ""))
    if digits.startswith("55") and len(digits) in (12, 13):
        digits = digits
    elif len(digits) in (10, 11):
        digits = f"55{digits}"
    else:
        raise ValueError("Telefone inválido. Informe DDD + número.")
    e164 = f"+{digits}"
    if not E164_BR_RE.match(e164):
        raise ValueError("Telefone fora do padrão brasileiro +55.")
    return e164


def e164_autorizado(raw: str, *, paises: tuple[str, ...] = ("+55",)) -> str:
    value = str(raw or "").strip()
    if not value.startswith("+"):
        value = para_e164_br(value)
    if not any(value.startswith(p) for p in paises):
        raise ValueError("País de destino não autorizado.")
    if value.startswith("+55") and not E164_BR_RE.match(value):
        raise ValueError("Número brasileiro fora do padrão +E.164.")
    if not re.match(r"^\+[1-9]\d{7,14}$", value):
        raise ValueError("Número fora do padrão +E.164.")
    return value
