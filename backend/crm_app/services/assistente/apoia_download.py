"""Download autenticado do Fhub Apoia, sempre pelo backend."""

from __future__ import annotations

import logging
import os
import re
from typing import Any, Iterator

import requests
from django.http import FileResponse, HttpResponse, StreamingHttpResponse

from crm_app.fhub_apoia_api import fhub_apoia_arquivo_existe_local
from crm_app.models import FhubApoia

logger = logging.getLogger(__name__)

_NOME_SEGURO = re.compile(r'[^A-Za-z0-9._ -]+')


def nome_download(nome: str) -> str:
    base = os.path.basename(nome or 'arquivo').replace('"', '').replace('\r', '').replace('\n', '')
    limpo = _NOME_SEGURO.sub('_', base).strip(' ._')
    return (limpo or 'arquivo')[:180]


def _cabecalhos(resposta: HttpResponse, nome: str) -> HttpResponse:
    resposta['Content-Disposition'] = f'attachment; filename="{nome}"'
    resposta['X-Content-Type-Options'] = 'nosniff'
    resposta['Cache-Control'] = 'private, no-store'
    return resposta


def _chunks(resposta: requests.Response) -> Iterator[bytes]:
    try:
        for pedaco in resposta.iter_content(chunk_size=64 * 1024):
            if pedaco:
                yield pedaco
    finally:
        resposta.close()


def resposta_download(arquivo: FhubApoia) -> HttpResponse:
    """
    Entrega o arquivo em stream.

    Disco local usa FileResponse. Cópia no R2 é lida pelo backend e retransmitida:
    a URL externa não vai para o navegador nem para o DownloadListener do Capacitor,
    que continua baixando pela rota autenticada do próprio Fhub.
    """
    nome = nome_download(arquivo.nome_original or arquivo.titulo or 'arquivo')
    if fhub_apoia_arquivo_existe_local(arquivo):
        resposta = FileResponse(arquivo.arquivo.open('rb'), as_attachment=True, filename=nome)
        return _cabecalhos(resposta, nome)

    if arquivo.url_externa:
        remoto = requests.get(arquivo.url_externa, stream=True, timeout=30)
        remoto.raise_for_status()
        resposta = StreamingHttpResponse(_chunks(remoto), content_type='application/octet-stream')
        return _cabecalhos(resposta, nome)

    raise FileNotFoundError('arquivo indisponivel')


def registrar_download(arquivo: FhubApoia, usuario: Any, empresa_id: int) -> None:
    arquivo.downloads_count = (arquivo.downloads_count or 0) + 1
    arquivo.save(update_fields=['downloads_count'])
    logger.info(
        '[assistente] download apoia empresa=%s usuario=%s arquivo=%s',
        empresa_id,
        getattr(usuario, 'id', None),
        arquivo.id,
    )
