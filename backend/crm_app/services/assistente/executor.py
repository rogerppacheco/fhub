"""Execução síncrona ou enfileirada dos comandos do assistente."""

from __future__ import annotations

import logging
from typing import Any

from django.conf import settings
from django.utils import timezone

from crm_app.assistente_models import AssistenteJob, AssistenteMensagem
from crm_app.services.assistente.handlers import card, executar_handler
from crm_app.services.assistente.mascaras import mascarar_texto
from crm_app.services.assistente.parser import parsear
from crm_app.services.assistente.registry import obter_comando, usuario_pode
from crm_app.services.rate_limit import permitir_requisicao

logger = logging.getLogger(__name__)


class AssistenteErro(Exception):
    def __init__(self, status: int, mensagem: str) -> None:
        super().__init__(mensagem)
        self.status = status
        self.mensagem = mensagem


def _limite() -> int:
    return int(getattr(settings, 'ASSISTENTE_LIMITE_POR_MINUTO', 30))


def checar_limite(empresa_id: int, usuario_id: int) -> None:
    permitido, retry = permitir_requisicao(
        f'assistente:{empresa_id}:{usuario_id}',
        _limite(),
        60,
    )
    if not permitido:
        raise AssistenteErro(429, f'Muitas consultas. Tente de novo em {retry} segundo(s).')


def _parametros_mascarados(comando: str, argumento: str) -> dict[str, str]:
    return {'comando': comando, 'argumento': mascarar_texto(argumento)}


def executar(
    empresa: Any,
    usuario: Any,
    texto: str,
    *,
    chave_idempotencia: str = '',
) -> tuple[int, dict[str, Any]]:
    if empresa is None:
        raise AssistenteErro(400, 'Empresa não identificada.')
    checar_limite(empresa.id, usuario.id)

    parsed = parsear(texto)
    if parsed.desconhecido or not parsed.codigo:
        raise AssistenteErro(400, 'Comando não reconhecido. Digite MENU para ver as opções.')

    comando = obter_comando(parsed.codigo)
    if comando is None:
        raise AssistenteErro(400, 'Comando não reconhecido. Digite MENU para ver as opções.')
    if not usuario_pode(usuario, comando):
        raise AssistenteErro(403, 'Você não tem permissão para este comando.')

    from crm_app.services.assistente.consultas_pap import COMANDOS_PAP, enfileirar_consulta_pap
    from crm_app.services.assistente.flag import consultas_pap_habilitadas

    if comando.codigo in COMANDOS_PAP:
        if not consultas_pap_habilitadas(empresa):
            raise AssistenteErro(403, 'As consultas ao vivo no PAP ainda não estão liberadas.')
        return enfileirar_consulta_pap(
            empresa,
            usuario,
            comando,
            parsed.argumento,
            chave_idempotencia=chave_idempotencia,
        )

    texto_mascarado = mascarar_texto(parsed.texto_original)
    logger.info(
        '[assistente] empresa=%s usuario=%s comando=%s modo=%s',
        empresa.id,
        usuario.id,
        comando.codigo,
        comando.modo,
    )

    mensagem_usuario = AssistenteMensagem.objects.create(
        empresa=empresa,
        usuario=usuario,
        papel=AssistenteMensagem.PAPEL_USER,
        comando=comando.codigo,
        texto_usuario=texto_mascarado,
    )

    if comando.status != 'ativo':
        resposta = card(
            comando.titulo,
            'Disponível na Fase 2.',
            badges=[{'texto': 'Em breve', 'tom': 'neutro'}],
            aviso=comando.descricao,
        )
        AssistenteMensagem.objects.create(
            empresa=empresa,
            usuario=usuario,
            papel=AssistenteMensagem.PAPEL_ASSISTANT,
            comando=comando.codigo,
            texto_usuario='',
            resposta_estruturada=resposta,
        )
        return 200, {'modo': 'SYNC', 'comando': comando.codigo, 'resposta': resposta}

    if comando.modo == 'SYNC':
        resposta = executar_handler(comando, usuario, parsed.argumento)
        AssistenteMensagem.objects.create(
            empresa=empresa,
            usuario=usuario,
            papel=AssistenteMensagem.PAPEL_ASSISTANT,
            comando=comando.codigo,
            resposta_estruturada=resposta,
        )
        return 200, {'modo': 'SYNC', 'comando': comando.codigo, 'resposta': resposta}

    job = AssistenteJob.objects.create(
        empresa=empresa,
        usuario=usuario,
        comando=comando.codigo,
        status=AssistenteJob.STATUS_PENDENTE,
        parametros_mascarados=_parametros_mascarados(comando.codigo, parsed.argumento),
        parametros_execucao={'argumento': parsed.argumento},
    )
    mensagem_usuario.job = job
    mensagem_usuario.save(update_fields=['job'])

    from crm_app.tasks_celery import processar_assistente_job

    try:
        async_result = processar_assistente_job.delay(job.id)
        job.task_id = str(getattr(async_result, 'id', '') or '')
        job.save(update_fields=['task_id', 'atualizado_em'])
    except Exception:
        logger.exception('[assistente] Falha ao enfileirar job %s', job.id)
        job.status = AssistenteJob.STATUS_ERRO
        job.erro_msg = 'Não foi possível enfileirar a consulta.'
        job.concluido_em = timezone.now()
        job.parametros_execucao = {}
        job.save(update_fields=['status', 'erro_msg', 'concluido_em', 'parametros_execucao', 'atualizado_em'])
        raise AssistenteErro(503, 'A fila de consultas está indisponível. Tente de novo.')

    return 202, {
        'modo': 'ASYNC',
        'comando': comando.codigo,
        'job_id': job.id,
        'status': job.status,
    }


def processar_job(job_id: int) -> None:
    """Roda no worker. Não dispara WhatsApp, e-mail nem Playwright no request HTTP."""
    job = AssistenteJob.all_objects.select_related('empresa', 'usuario').filter(pk=job_id).first()
    if job is None:
        logger.warning('[assistente] Job %s não encontrado', job_id)
        return
    if job.status not in (AssistenteJob.STATUS_PENDENTE, AssistenteJob.STATUS_EM_EXECUCAO):
        return

    from tenants.utils import tenant_context

    try:
        job.status = AssistenteJob.STATUS_EM_EXECUCAO
        job.save(update_fields=['status', 'atualizado_em'])
        comando = obter_comando(job.comando)
        argumento = str((job.parametros_execucao or {}).get('argumento') or '')
        if comando is None or comando.status != 'ativo':
            raise RuntimeError('Comando indisponível.')
        with tenant_context(job.empresa):
            resultado = executar_handler(comando, job.usuario, argumento)
        job.status = AssistenteJob.STATUS_CONCLUIDO
        job.resultado = resultado
        job.erro_msg = ''
    except Exception:
        logger.exception('[assistente] Job %s falhou comando=%s', job.id, job.comando)
        job.status = AssistenteJob.STATUS_ERRO
        job.erro_msg = 'Não foi possível concluir a consulta.'
        job.resultado = card(job.comando, job.erro_msg, badges=[{'texto': 'Erro', 'tom': 'alerta'}])
    finally:
        # O argumento bruto só existe enquanto o job roda, inclusive se a consulta falhar.
        job.parametros_execucao = {}
        job.concluido_em = timezone.now()
        job.save(update_fields=[
            'status', 'resultado', 'erro_msg', 'parametros_execucao', 'concluido_em', 'atualizado_em',
        ])
    if job.status in (AssistenteJob.STATUS_CONCLUIDO, AssistenteJob.STATUS_ERRO):
        with tenant_context(job.empresa):
            AssistenteMensagem.objects.create(
                empresa=job.empresa,
                usuario=job.usuario,
                papel=AssistenteMensagem.PAPEL_ASSISTANT,
                comando=job.comando,
                resposta_estruturada=job.resultado,
                job=job,
            )
