"""Enfileira consultas PAP do assistente web sem abrir Playwright no fhub-api."""
from __future__ import annotations

import hashlib
import logging
import uuid
from typing import Any

from django.conf import settings

from crm_app.assistente_models import AssistenteJob, AssistenteMensagem
from crm_app.pap_job_fila import PapJobFila, enfileirar_job_pap
from crm_app.services.assistente.executor import AssistenteErro
from crm_app.services.assistente.flag import consultas_pap_habilitadas
from crm_app.services.assistente.handlers import _vendas_por_chave
from crm_app.services.assistente.mascaras import mascarar_cpf, mascarar_texto, somente_digitos
from crm_app.services.assistente.registry import ComandoDef, usuario_pode
from crm_app.services.pap_consulta_web import fernet_disponivel, proteger_documento
from crm_app.services.rate_limit import permitir_requisicao

logger = logging.getLogger(__name__)

COMANDOS_PAP = {
    'CREDITO': 'analise_credito',
    'STATUS_ONLINE': 'status_online',
    'PEDIDO_ONLINE': 'consulta_pedido',
}

_MSG_FILA = 'Já há consultas ao vivo em andamento. Aguarde alguns segundos.'


def hash_documento(documento: str) -> str:
    return hashlib.sha256(somente_digitos(documento).encode('utf-8')).hexdigest()


def mascarar_os(valor: str) -> str:
    texto = (valor or '').strip()
    if len(texto) <= 4:
        return '***'
    return f'***{texto[-4:]}'


def _argumento_mascarado(argumento: str) -> str:
    mascarado = mascarar_texto(argumento)
    digitos = somente_digitos(argumento)
    if argumento.strip() and len(digitos) not in (11, 14):
        return mascarar_os(argumento)
    return mascarado


def _limite_minuto() -> int:
    return int(getattr(settings, 'ASSISTENTE_CONSULTAS_PAP_LIMITE_POR_MINUTO', 5) or 5)


def _teto_concorrencia() -> int:
    return int(getattr(settings, 'ASSISTENTE_CONSULTAS_PAP_CONCORRENCIA', 2) or 2)


def _resolver_documento(comando: str, argumento: str, usuario: Any) -> tuple[str, str]:
    """Devolve (documento, os_filtro). O documento não sai desta função em claro."""
    texto = (argumento or '').strip()
    digitos = somente_digitos(texto)
    if comando == 'CREDITO':
        # O canal web ainda não coleta o CPF do representante; CNPJ sem esse dado falharia no PAP.
        if len(digitos) != 11:
            raise AssistenteErro(400, 'Informe um CPF válido.')
        return digitos, ''
    vendas = list(_vendas_por_chave(texto, usuario)) if texto else []
    if vendas:
        cliente = getattr(vendas[0], 'cliente', None)
        documento = somente_digitos(getattr(cliente, 'cpf_cnpj', '') or '')
        if len(documento) not in (11, 14):
            raise AssistenteErro(400, 'A venda local não tem documento para consultar o PAP.')
        os_filtro = str(getattr(vendas[0], 'ordem_servico', '') or '')[:32]
        return documento, os_filtro
    if len(digitos) in (11, 14):
        return digitos, ''
    raise AssistenteErro(400, 'Informe o CPF, a O.S. ou o pedido.')


def _job_em_voo(empresa: Any, usuario: Any, tipo: str, documento_hash: str) -> PapJobFila | None:
    candidatos = PapJobFila.objects.filter(
        empresa=empresa,
        solicitado_por=usuario,
        tipo=tipo,
        canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE,
        status__in=(PapJobFila.STATUS_PENDENTE, PapJobFila.STATUS_PROCESSANDO),
    ).order_by('id')
    for job in candidatos:
        if str((job.payload or {}).get('documento_hash') or '') == documento_hash:
            return job
    return None


def enfileirar_consulta_pap(
    empresa: Any,
    usuario: Any,
    comando: ComandoDef,
    argumento: str,
    *,
    chave_idempotencia: str = '',
) -> tuple[int, dict[str, Any]]:
    if not consultas_pap_habilitadas(empresa):
        raise AssistenteErro(403, 'As consultas ao vivo no PAP ainda não estão liberadas.')
    if not usuario_pode(usuario, comando):
        raise AssistenteErro(403, 'Você não tem permissão para este comando.')
    if comando.codigo == 'CREDITO':
        from crm_app.whatsapp_webhook_handler import _verificar_limites_credito

        ok, msg = _verificar_limites_credito(usuario)
        if not ok:
            raise AssistenteErro(429, 'Aguarde um instante antes de nova análise de crédito.')

    permitido, retry = permitir_requisicao(
        f'assistente-pap:{empresa.id}:{usuario.id}',
        _limite_minuto(),
        60,
    )
    if not permitido:
        raise AssistenteErro(429, f'Muitas consultas ao vivo. Tente de novo em {retry} segundo(s).')

    documento, os_filtro = _resolver_documento(comando.codigo, argumento, usuario)
    documento_hash = hash_documento(documento)
    tipo = COMANDOS_PAP[comando.codigo]

    existente = _job_em_voo(empresa, usuario, tipo, documento_hash)
    if existente is not None and existente.assistente_job_id:
        return 202, {
            'modo': 'ASYNC',
            'comando': comando.codigo,
            'job_id': existente.assistente_job_id,
            'status': AssistenteJob.STATUS_PENDENTE,
            'reutilizado': True,
        }

    ativos = PapJobFila.objects.filter(
        empresa=empresa,
        canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE,
        tipo__in=tuple(COMANDOS_PAP.values()),
        status__in=(PapJobFila.STATUS_PENDENTE, PapJobFila.STATUS_PROCESSANDO),
    ).count()
    if ativos >= _teto_concorrencia():
        raise AssistenteErro(429, _MSG_FILA)

    chave = (chave_idempotencia or '').strip() or str(uuid.uuid4())
    if len(chave) > 80:
        raise AssistenteErro(400, 'Chave de consulta inválida.')

    texto_mascarado = f'{comando.codigo} {_argumento_mascarado(argumento)}'.strip()
    mensagem = AssistenteMensagem.objects.create(
        empresa=empresa,
        usuario=usuario,
        papel=AssistenteMensagem.PAPEL_USER,
        comando=comando.codigo,
        texto_usuario=texto_mascarado,
    )
    job = AssistenteJob.objects.create(
        empresa=empresa,
        usuario=usuario,
        comando=comando.codigo,
        status=AssistenteJob.STATUS_PENDENTE,
        parametros_mascarados={
            'comando': comando.codigo,
            'documento': mascarar_cpf(documento),
            **({'os': mascarar_os(os_filtro)} if os_filtro else {}),
        },
        parametros_execucao={},
    )
    mensagem.job = job
    mensagem.save(update_fields=['job'])

    protegido = proteger_documento(documento)
    payload: dict[str, Any] = {
        'empresa_id': empresa.id,
        'usuario_id': usuario.id,
        'documento_hash': documento_hash,
        'cpf_mascarado': mascarar_cpf(documento),
        'cpf_cifrado': fernet_disponivel(),
    }
    if comando.codigo == 'CREDITO':
        payload['documento'] = protegido
    else:
        payload['cpf'] = protegido
    if os_filtro:
        payload['os_filtro'] = os_filtro

    pap = enfileirar_job_pap(
        tipo,
        payload,
        telefone='',
        empresa=empresa,
        canal_retorno=PapJobFila.CANAL_WEB_ASSISTENTE,
        chave_idempotencia=chave,
        assistente_job=job,
        solicitado_por=usuario,
        nao_reenfileirar_automaticamente=True,
        max_tentativas=1,
    )
    if pap.assistente_job_id and pap.assistente_job_id != job.id:
        job.delete()
        return 202, {
            'modo': 'ASYNC',
            'comando': comando.codigo,
            'job_id': pap.assistente_job_id,
            'status': AssistenteJob.STATUS_PENDENTE,
            'reutilizado': True,
        }
    logger.info(
        '[assistente-pap] empresa=%s usuario=%s comando=%s job=%s',
        empresa.id,
        usuario.id,
        comando.codigo,
        job.id,
    )
    documento = ''
    return 202, {
        'modo': 'ASYNC',
        'comando': comando.codigo,
        'job_id': job.id,
        'status': job.status,
    }
