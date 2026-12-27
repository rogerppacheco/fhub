"""Link público de confirmação: hash do token e resumo sanitizado."""

from __future__ import annotations

import hashlib
import re
import secrets
from datetime import timedelta
from typing import Any

from django.conf import settings
from django.utils import timezone

from crm_app.assistente_models import ConfirmacaoClienteLink
from crm_app.services.assistente.mascaras import somente_digitos

CAMPOS_PERMITIDOS = ('plano', 'valor', 'endereco_parcial')
CAMPOS_PROIBIDOS = ('cpf', 'telefone', 'email', 'conta', 'agencia', 'cnpj')
_CPF_RE = re.compile(r'\d{3}\.?\d{3}\.?\d{3}-?\d{2}')
_TEL_RE = re.compile(r'(?:\(?\d{2}\)?\s*)\d{4,5}-?\d{4}')


class ConfirmacaoInvalida(ValueError):
    pass


def ttl_horas() -> int:
    return int(getattr(settings, 'CONFIRMACAO_CLIENTE_TTL_HORAS', 24))


def hash_token(token: str) -> str:
    return hashlib.sha256((token or '').encode('utf-8')).hexdigest()


def novo_token() -> str:
    return secrets.token_urlsafe(32)


def novo_protocolo() -> str:
    agora = timezone.localtime()
    return f'CF-{agora:%Y%m%d}-{secrets.token_hex(3).upper()}'


def sanitizar_resumo(bruto: Any) -> dict[str, str]:
    if not isinstance(bruto, dict):
        raise ConfirmacaoInvalida('Informe o resumo da confirmação.')
    chaves = {str(chave).strip().lower() for chave in bruto}
    if chaves & set(CAMPOS_PROIBIDOS):
        raise ConfirmacaoInvalida('O resumo não pode incluir dado pessoal.')
    extras = chaves - set(CAMPOS_PERMITIDOS)
    if extras:
        raise ConfirmacaoInvalida('O resumo aceita apenas plano, valor e endereço parcial.')

    limpo: dict[str, str] = {}
    for campo in CAMPOS_PERMITIDOS:
        valor = str(bruto.get(campo) or '').strip()
        if not valor:
            continue
        if _CPF_RE.search(valor) or _TEL_RE.search(valor) or '@' in valor:
            raise ConfirmacaoInvalida('O resumo não pode incluir dado pessoal.')
        if campo == 'endereco_parcial' and len(somente_digitos(valor)) >= 11:
            raise ConfirmacaoInvalida('O endereço deve ficar parcial.')
        limpo[campo] = valor[:180]
    if not limpo.get('plano'):
        raise ConfirmacaoInvalida('Informe o plano no resumo.')
    return limpo


def status_efetivo(link: ConfirmacaoClienteLink) -> str:
    if link.status == ConfirmacaoClienteLink.STATUS_PENDENTE and link.expira_em <= timezone.now():
        return ConfirmacaoClienteLink.STATUS_EXPIRADO
    return link.status


def prazo_padrao():
    return timezone.now() + timedelta(hours=ttl_horas())
