"""Links de confirmação do cliente: criação autenticada e resposta pública."""

from __future__ import annotations

import logging

from django.db import transaction
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from crm_app.assistente_models import ConfirmacaoClienteLink
from crm_app.models import Venda
from crm_app.perfis_acesso import GRUPOS_VISUALIZACAO_GESTAO
from crm_app.services.assistente.vender import sincronizar_rascunhos_do_link
from crm_app.services.assistente.confirmacao import (
    ConfirmacaoInvalida,
    hash_token,
    novo_protocolo,
    novo_token,
    prazo_padrao,
    sanitizar_resumo,
    status_efetivo,
)
from crm_app.services.rate_limit import permitir_requisicao
from crm_app.utils import is_member
from django.conf import settings

logger = logging.getLogger(__name__)

_MSG_PUBLICA = 'Link não encontrado.'


def _empresa(request):
    return getattr(request, 'empresa', None)


def _ip(request) -> str:
    encaminhado = request.META.get('HTTP_X_FORWARDED_FOR') or ''
    if encaminhado:
        return encaminhado.split(',')[0].strip()[:64]
    return str(request.META.get('REMOTE_ADDR') or '')[:64]


def _gestao(usuario) -> bool:
    return is_member(usuario, GRUPOS_VISUALIZACAO_GESTAO)


def _limite(chave: str, maximo: int, periodo: int):
    permitido, retry = permitir_requisicao(chave, maximo, periodo)
    if permitido:
        return None
    resposta = Response(
        {'detail': 'Muitas tentativas. Aguarde um instante.'},
        status=status.HTTP_429_TOO_MANY_REQUESTS,
    )
    if retry:
        resposta['Retry-After'] = str(retry)
    return resposta


def _serializar(link: ConfirmacaoClienteLink, url_publica: str | None = None) -> dict:
    corpo = {
        'id': link.id,
        'protocolo': link.protocolo,
        'resumo_exibicao': link.resumo_exibicao,
        'status': status_efetivo(link),
        'expira_em': link.expira_em.isoformat(),
        'respondido_em': link.respondido_em.isoformat() if link.respondido_em else None,
        'motivo_recusa': link.motivo_recusa,
        'criado_em': link.criado_em.isoformat(),
    }
    if url_publica:
        corpo['url_publica'] = url_publica
    return corpo


def _qs_vendedor(request):
    qs = ConfirmacaoClienteLink.objects.filter(empresa=_empresa(request))
    if not _gestao(request.user):
        qs = qs.filter(criado_por=request.user)
    return qs


class ConfirmacaoListaView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if _empresa(request) is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        itens = [_serializar(link) for link in _qs_vendedor(request).order_by('-criado_em')[:50]]
        return Response({'itens': itens})

    def post(self, request):
        empresa = _empresa(request)
        if empresa is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        bloqueio = _limite(
            f'confirmacao:criar:{empresa.id}:{request.user.id}',
            int(getattr(settings, 'CONFIRMACAO_CRIACAO_LIMITE', 20)),
            60,
        )
        if bloqueio:
            return bloqueio
        dados = request.data if isinstance(request.data, dict) else {}
        try:
            resumo = sanitizar_resumo(dados.get('resumo_exibicao'))
        except ConfirmacaoInvalida as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        venda = None
        venda_id = dados.get('venda_id')
        if venda_id not in (None, ''):
            try:
                venda = Venda.objects.filter(pk=int(venda_id), empresa=empresa).first()
            except (TypeError, ValueError):
                venda = None
            if venda is None:
                return Response({'detail': 'Venda não encontrada.'}, status=status.HTTP_404_NOT_FOUND)

        token = novo_token()
        link = ConfirmacaoClienteLink.objects.create(
            empresa=empresa,
            criado_por=request.user,
            venda=venda,
            protocolo=novo_protocolo(),
            token_hash=hash_token(token),
            resumo_exibicao=resumo,
            status=ConfirmacaoClienteLink.STATUS_PENDENTE,
            expira_em=prazo_padrao(),
        )
        logger.info(
            '[assistente] confirmacao criada empresa=%s usuario=%s link=%s',
            empresa.id,
            request.user.id,
            link.id,
        )
        return Response(
            _serializar(link, url_publica=f'/confirmar/{token}'),
            status=status.HTTP_201_CREATED,
        )


class ConfirmacaoDetalheView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, link_id: int):
        if _empresa(request) is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        link = _qs_vendedor(request).filter(pk=link_id).first()
        if link is None:
            return Response({'detail': 'Link não encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(_serializar(link))


def _link_publico(token: str) -> ConfirmacaoClienteLink | None:
    if not token or len(token) > 128:
        return None
    return (
        ConfirmacaoClienteLink.all_objects.select_related('empresa')
        .filter(token_hash=hash_token(token))
        .first()
    )


class ConfirmacaoPublicaView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def get(self, request, token: str):
        bloqueio = _limite(
            f'confirmacao:publica:{_ip(request)}:{hash_token(token)[:16]}',
            int(getattr(settings, 'CONFIRMACAO_PUBLICA_LIMITE', 30)),
            60,
        )
        if bloqueio:
            return bloqueio
        link = _link_publico(token)
        if link is None or not getattr(link.empresa, 'ativo', False):
            return Response({'detail': _MSG_PUBLICA}, status=status.HTTP_404_NOT_FOUND)
        if status_efetivo(link) == ConfirmacaoClienteLink.STATUS_EXPIRADO:
            sincronizar_rascunhos_do_link(link)
        return Response({
            'protocolo': link.protocolo,
            'nome_empresa': link.empresa.nome,
            'resumo_exibicao': link.resumo_exibicao,
            'status': status_efetivo(link),
            'expira_em': link.expira_em.isoformat(),
        })


class ConfirmacaoPublicaResponderView(APIView):
    authentication_classes = []
    permission_classes = [permissions.AllowAny]

    def post(self, request, token: str):
        bloqueio = _limite(
            f'confirmacao:responder:{_ip(request)}:{hash_token(token)[:16]}',
            int(getattr(settings, 'CONFIRMACAO_RESPOSTA_LIMITE', 10)),
            60,
        )
        if bloqueio:
            return bloqueio
        dados = request.data if isinstance(request.data, dict) else {}
        acao = str(dados.get('acao') or '').strip().upper()
        if acao not in ('CONFIRMAR', 'RECUSAR'):
            return Response({'detail': 'Informe CONFIRMAR ou RECUSAR.'}, status=status.HTTP_400_BAD_REQUEST)
        motivo = str(dados.get('motivo') or '').strip()[:280]
        if acao == 'RECUSAR' and not motivo:
            motivo = 'Cliente solicitou ajuste.'

        with transaction.atomic():
            link = (
                ConfirmacaoClienteLink.all_objects.select_for_update()
                .select_related('empresa')
                .filter(token_hash=hash_token(token))
                .first()
            )
            if link is None or not getattr(link.empresa, 'ativo', False):
                return Response({'detail': _MSG_PUBLICA}, status=status.HTTP_404_NOT_FOUND)
            if link.status != ConfirmacaoClienteLink.STATUS_PENDENTE:
                if link.status == ConfirmacaoClienteLink.STATUS_EXPIRADO or status_efetivo(link) == ConfirmacaoClienteLink.STATUS_EXPIRADO:
                    return Response({'detail': 'Este link expirou.'}, status=status.HTTP_410_GONE)
                return Response({'detail': 'Este link já foi respondido.'}, status=status.HTTP_409_CONFLICT)
            if link.expira_em <= timezone.now():
                link.status = ConfirmacaoClienteLink.STATUS_EXPIRADO
                link.save(update_fields=['status', 'atualizado_em'])
                sincronizar_rascunhos_do_link(link)
                return Response({'detail': 'Este link expirou.'}, status=status.HTTP_410_GONE)
            link.status = (
                ConfirmacaoClienteLink.STATUS_CONFIRMADO
                if acao == 'CONFIRMAR'
                else ConfirmacaoClienteLink.STATUS_RECUSADO
            )
            link.respondido_em = timezone.now()
            link.motivo_recusa = motivo if acao == 'RECUSAR' else ''
            link.save(update_fields=['status', 'respondido_em', 'motivo_recusa', 'atualizado_em'])
            sincronizar_rascunhos_do_link(link)

        logger.info('[assistente] confirmacao respondida link=%s status=%s', link.id, link.status)
        return Response({
            'protocolo': link.protocolo,
            'status': link.status,
            'respondido_em': link.respondido_em.isoformat(),
        })
