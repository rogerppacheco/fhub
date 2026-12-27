"""Executa no worker PAP as consultas do assistente web pelos handlers reais."""
from __future__ import annotations

import logging
from typing import Any

from django.conf import settings

from crm_app.pap_job_fila import PapJobFila
from crm_app.services.assistente.mascaras import mascarar_cpf, somente_digitos
from crm_app.services.pap_saida_consulta import (
    SaidaConsultaWeb,
    ativar_saida_web,
    desativar_saida_web,
    marcar_etapa_job_web,
    mensagem_erro_amigavel,
)
from crm_app.services.telefonia.crypto import decrypt_secret

logger = logging.getLogger(__name__)

_PREFIXO_FERNET = 'fernet:'


class ConsultaWebErro(Exception):
    def __init__(self, mensagem: str) -> None:
        super().__init__(mensagem)
        self.mensagem = mensagem


def fernet_disponivel() -> bool:
    return bool(str(getattr(settings, 'TELEFONIA_FERNET_KEY', '') or '').strip())


def proteger_documento(valor: str) -> str:
    """Cifra o documento em trânsito quando a chave Fernet existe."""
    digitos = somente_digitos(valor)
    if not digitos or not fernet_disponivel():
        return digitos
    from crm_app.services.telefonia.crypto import encrypt_secret

    return _PREFIXO_FERNET + encrypt_secret(digitos)


def revelar_documento(valor: str) -> str:
    bruto = str(valor or '')
    if bruto.startswith(_PREFIXO_FERNET):
        return somente_digitos(decrypt_secret(bruto[len(_PREFIXO_FERNET):]))
    return somente_digitos(bruto)


def payload_para_bloqueio(job: PapJobFila) -> dict[str, Any]:
    payload = dict(job.payload or {})
    if payload.get('cpf'):
        payload['cpf'] = revelar_documento(str(payload.get('cpf') or ''))
    if payload.get('documento'):
        payload['documento'] = revelar_documento(str(payload.get('documento') or ''))
    if payload.get('cpf_representante'):
        payload['cpf_representante'] = revelar_documento(str(payload.get('cpf_representante') or ''))
    return payload


def _chave_pool(usuario_id: int) -> str:
    return f'web-{int(usuario_id)}'


def executar_consulta_web(job: PapJobFila) -> dict[str, Any]:
    """Chama o handler real já usado pelo WhatsApp, sem telefone e sem sessão."""
    from crm_app.whatsapp_webhook_handler import (
        _executar_analise_credito_background,
        _executar_consulta_pedido_background,
        _executar_consulta_status_online_background,
    )

    payload = job.payload or {}
    usuario_id = int(payload.get('usuario_id') or 0)
    if usuario_id <= 0:
        raise ConsultaWebErro('Não foi possível identificar quem solicitou a consulta.')

    documento = revelar_documento(str(payload.get('documento') or payload.get('cpf') or ''))
    if len(documento) not in (11, 14):
        raise ConsultaWebErro('Documento inválido para a consulta ao PAP.')

    saida = SaidaConsultaWeb(tipo=job.tipo)
    tokens = ativar_saida_web(saida, job.id)
    try:
        marcar_etapa_job_web('CONSULTANDO')
        chave = _chave_pool(usuario_id)
        if job.tipo == 'analise_credito':
            representante = revelar_documento(str(payload.get('cpf_representante') or ''))
            _executar_analise_credito_background(
                chave,
                usuario_id,
                documento,
                representante or None,
            )
        elif job.tipo == 'status_online':
            _executar_consulta_status_online_background(
                chave,
                documento,
                payload.get('os_filtro') or None,
                None,
            )
        elif job.tipo == 'consulta_pedido':
            _executar_consulta_pedido_background(chave, usuario_id, documento)
        else:
            raise ConsultaWebErro('Consulta ao PAP indisponível.')
    finally:
        desativar_saida_web(tokens)
        documento = ''

    if saida.ok and saida.card:
        marcar_etapa_job_web('CONCLUIDO')
        return saida.card
    motivo = saida.erro or (saida.textos[-1] if saida.textos else '')
    raise ConsultaWebErro(mensagem_erro_amigavel(motivo))


def mascarar_documento_payload(valor: str) -> str:
    return mascarar_cpf(somente_digitos(valor))
