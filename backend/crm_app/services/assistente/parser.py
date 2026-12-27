"""Parser determinístico dos comandos do assistente."""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass


@dataclass(frozen=True)
class ComandoParseado:
    codigo: str | None
    argumento: str
    texto_original: str
    desconhecido: bool = False


_ALIASES: dict[str, str] = {
    'MENU': 'MENU',
    'AJUDA': 'MENU',
    'HELP': 'MENU',
    'OPCOES': 'MENU',
    'DFV': 'DFV',
    'LINKDFV': 'LINK_DFV',
    'CDOE': 'CDOE',
    'VIABILIDADE': 'VIABILIDADE',
    'VIABILIDADES': 'VIABILIDADE',
    'INCLUSAO': 'INCLUSAO',
    'STATUS': 'STATUS',
    'FATURA': 'FATURA',
    'FATURAS': 'FATURA',
    'CONTA': 'CONTA',
    'CONTAS': 'CONTA',
    'MATERIAL': 'APOIA',
    'MATERIAIS': 'APOIA',
    'APOIA': 'APOIA',
    'ANDAMENTO': 'ANDAMENTO',
    'ANDAMENTOS': 'ANDAMENTO',
    'CREDITO': 'CREDITO',
    'PEDIDO': 'PEDIDO',
    'PEDIDOS': 'PEDIDO',
    'STATUSONLINE': 'STATUS_ONLINE',
    'STATUS_ONLINE': 'STATUS_ONLINE',
    'PEDIDOONLINE': 'PEDIDO_ONLINE',
    'PEDIDO_ONLINE': 'PEDIDO_ONLINE',
    'BIO': 'BIO',
    'VENDER': 'VENDER',
    'VENDA': 'VENDER',
    'COMISSAO': 'COMISSAO',
    'COMISSIONAMENTO': 'COMISSAO',
    'ROUBO': 'ROUBO',
    'IA': 'IA',
}

_COMPOSTOS: tuple[tuple[str, str, str], ...] = (
    ('LINK', 'DFV', 'LINK_DFV'),
    ('DFV', 'LINK', 'LINK_DFV'),
    ('PAINEL', 'DFV', 'LINK_DFV'),
    ('NOVA', 'VENDA', 'NOVA_VENDA'),
    ('STATUS', 'ONLINE', 'STATUS_ONLINE'),
    ('PEDIDO', 'ONLINE', 'PEDIDO_ONLINE'),
)


def normalizar(texto: str) -> str:
    sem_acento = unicodedata.normalize('NFKD', texto or '')
    sem_acento = ''.join(ch for ch in sem_acento if not unicodedata.combining(ch))
    return re.sub(r'\s+', ' ', sem_acento).strip().upper()


def parsear(texto: str) -> ComandoParseado:
    """Reconhece ``COMANDO argumento``. Texto livre fica sem código, para a IA."""
    original = (texto or '').strip()
    limpo = normalizar(original)
    if not limpo:
        return ComandoParseado(None, '', original, desconhecido=True)

    partes = limpo.split(' ')
    if len(partes) >= 2:
        for a, b, codigo in _COMPOSTOS:
            if partes[0] == a and partes[1] == b:
                return ComandoParseado(codigo, ' '.join(partes[2:]), original)

    codigo = _ALIASES.get(partes[0])
    if codigo:
        argumento = original.split(None, 1)[1].strip() if len(original.split(None, 1)) > 1 else ''
        return ComandoParseado(codigo, argumento, original)

    # Um único token em caixa de comando, sem bater no catálogo, é inválido.
    if len(partes) == 1 and re.fullmatch(r'[A-Z0-9_]{2,32}', partes[0]) and not partes[0].isdigit():
        return ComandoParseado(None, original, original, desconhecido=True)

    return ComandoParseado('IA', original, original)
