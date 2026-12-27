"""Mascaramento de documentos e telefones em logs e persistência."""

from __future__ import annotations

import re

_CPF_RE = re.compile(r'(?<!\d)(\d{3}\.?\d{3}\.?\d{3}-?\d{2})(?!\d)')
_CNPJ_RE = re.compile(r'(?<!\d)(\d{2}\.?\d{3}\.?\d{3}/?\d{4}-?\d{2})(?!\d)')
_TEL_RE = re.compile(r'(?<!\d)(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)\d{4,5}-?\d{4}(?!\d)')


def somente_digitos(valor: str) -> str:
    return re.sub(r'\D', '', valor or '')


def mascarar_cpf(valor: str) -> str:
    digitos = somente_digitos(valor)
    if len(digitos) == 11:
        return f'***.***.***-{digitos[-2:]}'
    if len(digitos) == 14:
        return f'**.***.***/****-{digitos[-2:]}'
    return '***'


def mascarar_telefone(valor: str) -> str:
    digitos = somente_digitos(valor)
    if len(digitos) < 4:
        return '***'
    return f'***{digitos[-4:]}'


def mascarar_texto(texto: str) -> str:
    """Substitui CPF, CNPJ e telefone no texto livre antes de gravar ou logar."""

    def _cpf(match: re.Match[str]) -> str:
        return mascarar_cpf(match.group(1))

    def _cnpj(match: re.Match[str]) -> str:
        return mascarar_cpf(match.group(1))

    def _tel(match: re.Match[str]) -> str:
        return mascarar_telefone(match.group(0))

    mascarado = _CNPJ_RE.sub(_cnpj, texto or '')
    mascarado = _CPF_RE.sub(_cpf, mascarado)
    return _TEL_RE.sub(_tel, mascarado)
