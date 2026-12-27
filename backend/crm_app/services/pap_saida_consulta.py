"""Saída estruturada das consultas PAP no canal WEB_ASSISTENTE.

O caminho WhatsApp permanece inalterado: estes helpers só ficam ativos
enquanto o processador executa um job com ``canal_retorno='WEB_ASSISTENTE'``.
"""
from __future__ import annotations

from contextvars import ContextVar, Token
from dataclasses import dataclass, field
from datetime import timedelta
from typing import Any

from django.utils import timezone

from crm_app.pap_login_microsoft import ESPERA_APROVACAO_MFA_SEGUNDOS
from crm_app.services.assistente.mascaras import mascarar_texto

_SAIDA: ContextVar['SaidaConsultaWeb | None'] = ContextVar('pap_saida_web', default=None)
_JOB_ID: ContextVar[int | None] = ContextVar('pap_job_web_id', default=None)


@dataclass
class SaidaConsultaWeb:
    tipo: str
    ok: bool = False
    textos: list[str] = field(default_factory=list)
    card: dict[str, Any] | None = None
    erro: str = ''

    def registrar_texto(self, mensagem: str) -> None:
        texto = mascarar_texto(str(mensagem or ''))
        if texto:
            self.textos.append(texto[:400])
        if not self.ok and texto and not self.erro:
            self.erro = mensagem_erro_amigavel(texto)

    def concluir(self, card: dict[str, Any]) -> None:
        self.ok = True
        self.card = card
        self.erro = ''


def saida_atual() -> SaidaConsultaWeb | None:
    return _SAIDA.get()


def job_web_atual() -> int | None:
    return _JOB_ID.get()


def ativar_saida_web(saida: SaidaConsultaWeb, job_id: int) -> tuple[Token, Token]:
    return _SAIDA.set(saida), _JOB_ID.set(job_id)


def desativar_saida_web(tokens: tuple[Token, Token]) -> None:
    _SAIDA.reset(tokens[0])
    _JOB_ID.reset(tokens[1])


def mensagem_erro_amigavel(texto: str) -> str:
    baixo = (texto or '').lower()
    if 'authenticator' in baixo or 'mfa' in baixo:
        return 'A aprovação no Microsoft Authenticator não foi concluída a tempo.'
    if 'credencial' in baixo or 'senha' in baixo or 'login pap' in baixo or 'nenhum' in baixo:
        return 'A credencial do PAP não está disponível para esta consulta.'
    if 'em uso' in baixo or 'ocupad' in baixo:
        return 'Já há consultas ao vivo em andamento. Aguarde alguns segundos.'
    if 'operadora' in baixo or 'pap nio' in baixo or 'desativad' in baixo:
        return 'A consulta ao PAP não está disponível para esta operadora.'
    if 'timeout' in baixo or 'tempo' in baixo:
        return 'A consulta ao PAP demorou demais. Tente novamente.'
    return 'Não foi possível concluir a consulta ao PAP.'


def marcar_etapa_job_web(etapa: str, *, mfa: bool = False) -> None:
    job_id = job_web_atual()
    if not job_id:
        return
    from crm_app.assistente_models import AssistenteJob
    from crm_app.pap_job_fila import PapJobFila

    campos: dict[str, Any] = {'etapa_atual': etapa}
    if mfa:
        campos['mfa_expira_em'] = timezone.now() + timedelta(seconds=ESPERA_APROVACAO_MFA_SEGUNDOS)
    else:
        campos['mfa_expira_em'] = None
    PapJobFila.objects.filter(pk=job_id, canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE).update(**campos)
    job = PapJobFila.objects.filter(pk=job_id).only('assistente_job_id').first()
    if job and job.assistente_job_id and etapa in ('CONSULTANDO', 'AGUARDANDO_MFA'):
        AssistenteJob.all_objects.filter(pk=job.assistente_job_id).update(
            status=AssistenteJob.STATUS_EM_EXECUCAO,
        )


def card_pedidos(titulo: str, detalhes: list[dict[str, Any]], *, sem_resultado: bool) -> dict[str, Any]:
    if sem_resultado or not detalhes:
        return {
            'titulo': titulo,
            'resumo': 'Nenhum pedido dos últimos 30 dias foi encontrado no PAP.',
            'badges': [{'texto': 'Sem pedido', 'tom': 'neutro'}],
            'texto_copia': f'{titulo}: nenhum pedido nos últimos 30 dias.',
        }
    linhas: list[list[str]] = []
    for item in detalhes[:10]:
        linhas.append([
            str(item.get('numero_os') or '—'),
            str(item.get('status') or '—'),
            str(item.get('data_hora') or '—'),
            str(item.get('plano') or '—'),
        ])
    resumo = f'{len(linhas)} pedido(s) localizado(s) no PAP.'
    return {
        'titulo': titulo,
        'resumo': resumo,
        'colunas': ['O.S.', 'Status', 'Data', 'Plano'],
        'linhas': linhas,
        'badges': [{'texto': 'PAP', 'tom': 'ok'}],
        'texto_copia': resumo,
    }


def card_credito(*, aprovado: bool, detalhe: str, formas: str) -> dict[str, Any]:
    resumo = 'Crédito aprovado.' if aprovado else 'Crédito negado para este documento.'
    aviso = mascarar_texto(detalhe or '')[:240]
    badges = [{'texto': 'Aprovado' if aprovado else 'Negado', 'tom': 'ok' if aprovado else 'alerta'}]
    if formas:
        badges.append({'texto': formas, 'tom': 'neutro'})
    return {
        'titulo': 'Crédito',
        'resumo': resumo,
        'aviso': aviso,
        'badges': badges,
        'texto_copia': resumo,
    }
