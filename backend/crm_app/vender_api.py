"""APIs do rascunho Vender do assistente, isoladas por tenant."""

from __future__ import annotations

import logging

from django.conf import settings
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from crm_app.assistente_models import ConfirmacaoClienteLink, VendaAssistenteRascunho
from crm_app.models import FormaPagamento, Plano
from crm_app.perfis_acesso import GRUPOS_VISUALIZACAO_GESTAO
from crm_app.services.assistente.confirmacao import (
    ConfirmacaoInvalida,
    hash_token,
    novo_protocolo,
    novo_token,
    prazo_padrao,
    sanitizar_resumo,
    status_efetivo,
)
from crm_app.services.assistente.flag import executor_vender_disponivel, vender_habilitado
from crm_app.services.assistente.vender import (
    VenderErro,
    aplicar_dados,
    serializar_rascunho,
    sincronizar_rascunho,
)
from crm_app.services.rate_limit import permitir_requisicao
from crm_app.utils import is_member

logger = logging.getLogger(__name__)


def _empresa(request):
    return getattr(request, 'empresa', None)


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


def _qs(request):
    qs = VendaAssistenteRascunho.objects.filter(empresa=_empresa(request)).select_related(
        'plano',
        'forma_pagamento',
        'confirmacao_link',
        'pap_job',
    )
    if not _gestao(request.user):
        qs = qs.filter(criado_por=request.user)
    return qs


def _rascunho(request, rascunho_id: int) -> VendaAssistenteRascunho | None:
    return _qs(request).filter(pk=rascunho_id).first()


def _erro(exc: VenderErro) -> Response:
    return Response({'detail': exc.mensagem}, status=exc.status)


class VenderOpcoesView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        empresa = _empresa(request)
        if empresa is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        planos = [
            {'id': item.id, 'nome': item.nome, 'valor': str(item.valor)}
            for item in Plano.objects.filter(empresa=empresa, ativo=True).order_by('nome', 'id')
        ]
        formas = [
            {'id': item.id, 'nome': item.nome, 'aplica_desconto': item.aplica_desconto}
            for item in FormaPagamento.objects.filter(empresa=empresa, ativo=True).order_by('nome', 'id')
        ]
        return Response({
            'planos': planos,
            'formas_pagamento': formas,
            'vender_habilitado': vender_habilitado(empresa),
        })


class VenderRascunhoListaView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if _empresa(request) is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        itens = [serializar_rascunho(item) for item in _qs(request).order_by('-criado_em')[:30]]
        return Response({'itens': itens})

    def post(self, request):
        empresa = _empresa(request)
        if empresa is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        bloqueio = _limite(
            f'vender:rascunho:{empresa.id}:{request.user.id}',
            int(getattr(settings, 'ASSISTENTE_VENDER_RASCUNHO_LIMITE', 20)),
            60,
        )
        if bloqueio:
            return bloqueio
        dados = request.data if isinstance(request.data, dict) else {}
        rascunho = VendaAssistenteRascunho(
            empresa=empresa,
            criado_por=request.user,
            status=VendaAssistenteRascunho.STATUS_RASCUNHO,
            expira_em=timezone.now(),
        )
        try:
            aplicar_dados(rascunho, dados, criar=True)
        except VenderErro as exc:
            return _erro(exc)
        rascunho.save()
        logger.info(
            '[assistente] rascunho vender criado empresa=%s usuario=%s rascunho=%s',
            empresa.id,
            request.user.id,
            rascunho.id,
        )
        return Response(serializar_rascunho(rascunho), status=status.HTTP_201_CREATED)


class VenderRascunhoDetalheView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, rascunho_id: int):
        if _empresa(request) is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        rascunho = _rascunho(request, rascunho_id)
        if rascunho is None:
            return Response({'detail': 'Rascunho não encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        return Response(serializar_rascunho(sincronizar_rascunho(rascunho)))

    def patch(self, request, rascunho_id: int):
        if _empresa(request) is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        rascunho = _rascunho(request, rascunho_id)
        if rascunho is None:
            return Response({'detail': 'Rascunho não encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        rascunho = sincronizar_rascunho(rascunho)
        if rascunho.status not in (
            VendaAssistenteRascunho.STATUS_RASCUNHO,
            VendaAssistenteRascunho.STATUS_AGUARDANDO_CONFIRMACAO,
        ):
            return Response({'detail': 'Este rascunho não pode mais ser editado.'}, status=status.HTTP_409_CONFLICT)
        dados = request.data if isinstance(request.data, dict) else {}
        altera_confirmacao = any(
            campo in dados
            for campo in ('plano_id', 'plano', 'forma_pagamento_id', 'forma_pagamento', 'endereco_resumo')
        )
        try:
            aplicar_dados(rascunho, dados, criar=False)
        except VenderErro as exc:
            return _erro(exc)
        if (
            altera_confirmacao
            and rascunho.status == VendaAssistenteRascunho.STATUS_AGUARDANDO_CONFIRMACAO
            and rascunho.confirmacao_link_id
        ):
            ConfirmacaoClienteLink.objects.filter(pk=rascunho.confirmacao_link_id).update(
                status=ConfirmacaoClienteLink.STATUS_EXPIRADO,
            )
            rascunho.confirmacao_link = None
            rascunho.status = VendaAssistenteRascunho.STATUS_RASCUNHO
        rascunho.save()
        return Response(serializar_rascunho(rascunho))

    def delete(self, request, rascunho_id: int):
        if _empresa(request) is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        rascunho = _rascunho(request, rascunho_id)
        if rascunho is None:
            return Response({'detail': 'Rascunho não encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        rascunho.status = VendaAssistenteRascunho.STATUS_CANCELADO
        rascunho.erro_msg = ''
        rascunho.save(update_fields=['status', 'erro_msg', 'atualizado_em'])
        rascunho.limpar_dados_sensiveis()
        return Response(status=status.HTTP_204_NO_CONTENT)


class VenderGerarConfirmacaoView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, rascunho_id: int):
        empresa = _empresa(request)
        if empresa is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        bloqueio = _limite(
            f'vender:confirmacao:{empresa.id}:{request.user.id}',
            int(getattr(settings, 'ASSISTENTE_VENDER_CONFIRMACAO_LIMITE', 10)),
            60,
        )
        if bloqueio:
            return bloqueio
        rascunho = _rascunho(request, rascunho_id)
        if rascunho is None:
            return Response({'detail': 'Rascunho não encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        rascunho = sincronizar_rascunho(rascunho)
        if rascunho.status not in (
            VendaAssistenteRascunho.STATUS_RASCUNHO,
            VendaAssistenteRascunho.STATUS_AGUARDANDO_CONFIRMACAO,
        ):
            return Response({'detail': 'Este rascunho não pode mais gerar confirmação.'}, status=status.HTTP_409_CONFLICT)
        if rascunho.plano_id is None:
            return Response({'detail': 'Escolha o plano antes de gerar a confirmação.'}, status=status.HTTP_400_BAD_REQUEST)
        endereco = rascunho.endereco_resumo or {}
        cep = str(endereco.get('cep') or '')
        numero = str(endereco.get('numero') or '')
        if not cep or not numero:
            return Response({'detail': 'Informe CEP e número antes de gerar a confirmação.'}, status=status.HTTP_400_BAD_REQUEST)
        valor = f'R$ {rascunho.plano.valor}'
        try:
            resumo = sanitizar_resumo({
                'plano': rascunho.plano.nome,
                'valor': valor,
                'endereco_parcial': f'número {numero}',
            })
        except ConfirmacaoInvalida as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        if rascunho.confirmacao_link_id:
            ConfirmacaoClienteLink.objects.filter(
                pk=rascunho.confirmacao_link_id,
                status=ConfirmacaoClienteLink.STATUS_PENDENTE,
            ).update(status=ConfirmacaoClienteLink.STATUS_EXPIRADO)
        token = novo_token()
        link = ConfirmacaoClienteLink.objects.create(
            empresa=empresa,
            criado_por=request.user,
            protocolo=novo_protocolo(),
            token_hash=hash_token(token),
            resumo_exibicao=resumo,
            status=ConfirmacaoClienteLink.STATUS_PENDENTE,
            expira_em=prazo_padrao(),
        )
        rascunho.confirmacao_link = link
        rascunho.status = VendaAssistenteRascunho.STATUS_AGUARDANDO_CONFIRMACAO
        rascunho.save(update_fields=['confirmacao_link', 'status', 'atualizado_em'])
        corpo = serializar_rascunho(rascunho)
        corpo['url_publica'] = f'/confirmar/{token}'
        return Response(corpo, status=status.HTTP_201_CREATED)


class VenderEnviarPapView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, rascunho_id: int):
        empresa = _empresa(request)
        if empresa is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        if not vender_habilitado(empresa):
            return Response(
                {'detail': 'A venda assistida ainda não está liberada para esta empresa.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        bloqueio = _limite(
            f'vender:envio:{empresa.id}:{request.user.id}',
            int(getattr(settings, 'ASSISTENTE_VENDER_ENVIO_LIMITE', 5)),
            60,
        )
        if bloqueio:
            return bloqueio
        rascunho = _rascunho(request, rascunho_id)
        if rascunho is None:
            return Response({'detail': 'Rascunho não encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        rascunho = sincronizar_rascunho(rascunho)
        link = rascunho.confirmacao_link
        if link is None or status_efetivo(link) != ConfirmacaoClienteLink.STATUS_CONFIRMADO:
            return Response(
                {'detail': 'Aguarde a confirmação do cliente antes de enviar ao PAP.'},
                status=status.HTTP_409_CONFLICT,
            )
        dados = request.data if isinstance(request.data, dict) else {}
        chave = str(dados.get('chave_idempotencia') or '').strip()
        if not chave:
            return Response({'detail': 'Informe a chave de idempotência.'}, status=status.HTTP_400_BAD_REQUEST)
        if not executor_vender_disponivel():
            return Response(
                {
                    'detail': 'O envio real ao PAP ainda não está disponível nesta etapa.',
                    'codigo': 'executor_pendente_2c2',
                },
                status=status.HTTP_501_NOT_IMPLEMENTED,
            )
        return Response(
            {
                'detail': 'O envio real ao PAP ainda não está disponível nesta etapa.',
                'codigo': 'executor_pendente_2c2',
            },
            status=status.HTTP_501_NOT_IMPLEMENTED,
        )


class VenderStatusView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, rascunho_id: int):
        if _empresa(request) is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        rascunho = _rascunho(request, rascunho_id)
        if rascunho is None:
            return Response({'detail': 'Rascunho não encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        rascunho = sincronizar_rascunho(rascunho)
        corpo = serializar_rascunho(rascunho)
        corpo['vender_habilitado'] = vender_habilitado(_empresa(request))
        return Response(corpo)
