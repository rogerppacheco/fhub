"""Download autenticado do Fhub Apoia, sempre pelo backend."""

from __future__ import annotations

import ipaddress
import logging
import os
import re
import socket
from typing import Any, Iterator
from urllib.parse import urlparse

import requests
from django.conf import settings
from django.http import FileResponse, HttpResponse, StreamingHttpResponse

from crm_app.fhub_apoia_api import fhub_apoia_arquivo_existe_local
from crm_app.models import FhubApoia

logger = logging.getLogger(__name__)

_NOME_SEGURO = re.compile(r'[^A-Za-z0-9._ -]+')
_TIMEOUT_R2 = (5, 60)


def nome_download(nome: str) -> str:
    base = os.path.basename(nome or 'arquivo').replace('"', '').replace('\r', '').replace('\n', '')
    limpo = _NOME_SEGURO.sub('_', base).strip(' ._')
    return (limpo or 'arquivo')[:180]


def _cabecalhos(resposta: HttpResponse, nome: str) -> HttpResponse:
    resposta['Content-Disposition'] = f'attachment; filename="{nome}"'
    resposta['X-Content-Type-Options'] = 'nosniff'
    resposta['Cache-Control'] = 'private, no-store'
    return resposta


def _ip_bloqueado(valor: str) -> bool:
    try:
        ip = ipaddress.ip_address(valor)
    except ValueError:
        return False
    return bool(
        ip.is_private
        or ip.is_loopback
        or ip.is_link_local
        or ip.is_reserved
        or ip.is_multicast
        or ip.is_unspecified
    )


def _hosts_r2_permitidos() -> set[str]:
    hosts: set[str] = set()
    publico = str(getattr(settings, 'CLOUDFLARE_R2_PUBLIC_URL', '') or '').strip()
    hostname = urlparse(publico).hostname
    if hostname:
        hosts.add(hostname.lower().rstrip('.'))
    conta = str(getattr(settings, 'CLOUDFLARE_R2_ACCOUNT_ID', '') or '').strip().lower()
    if conta:
        hosts.add(f'{conta}.r2.cloudflarestorage.com')
    return hosts


def url_r2_permitida(url: str) -> bool:
    """Aceita só HTTPS do host público do R2, sem IP privado ou loopback."""
    parsed = urlparse(url or '')
    host = (parsed.hostname or '').lower().rstrip('.')
    if parsed.scheme != 'https' or not host or parsed.username or parsed.password:
        return False
    if _ip_bloqueado(host):
        return False
    permitidos = _hosts_r2_permitidos()
    if host not in permitidos and not host.endswith('.r2.cloudflarestorage.com'):
        return False
    try:
        resolvidos = socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)
    except socket.gaierror:
        return False
    return all(not _ip_bloqueado(item[4][0]) for item in resolvidos)


def _tipo_seguro(valor: str | None) -> str:
    tipo = (valor or '').split(';', 1)[0].strip().lower()
    if not tipo or '\r' in tipo or '\n' in tipo or tipo in {'text/html', 'application/xhtml+xml'}:
        return 'application/octet-stream'
    return tipo


def _tamanho_seguro(valor: str | None) -> str | None:
    texto = (valor or '').strip()
    if texto.isdigit():
        return texto
    return None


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
        if not url_r2_permitida(arquivo.url_externa):
            logger.warning('[assistente] download apoia recusou origem externa arquivo=%s', arquivo.id)
            raise FileNotFoundError('arquivo indisponivel')
        remoto = requests.get(
            arquivo.url_externa,
            stream=True,
            timeout=_TIMEOUT_R2,
            allow_redirects=False,
        )
        try:
            if remoto.status_code != 200:
                raise FileNotFoundError('arquivo indisponivel')
        except Exception:
            remoto.close()
            raise
        resposta = StreamingHttpResponse(
            _chunks(remoto),
            content_type=_tipo_seguro(remoto.headers.get('Content-Type')),
        )
        tamanho = _tamanho_seguro(remoto.headers.get('Content-Length'))
        if tamanho:
            resposta['Content-Length'] = tamanho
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
