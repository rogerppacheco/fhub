"""Endpoints DRF do assistente web, escopados ao tenant."""

from __future__ import annotations

from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from crm_app.assistente_models import AssistenteJob, AssistenteMensagem
from crm_app.fhub_apoia_api import fhub_apoia_disponivel
from crm_app.models import FhubApoia
from crm_app.services.assistente.apoia_download import registrar_download, resposta_download
from crm_app.services.assistente.executor import AssistenteErro, executar
from crm_app.services.assistente.flag import vender_habilitado
from crm_app.services.assistente.registry import comandos_visiveis, serializar_comando
from crm_app.utils import is_member


def _empresa(request):
    return getattr(request, 'empresa', None)


def _admin_tenant(usuario) -> bool:
    return is_member(usuario, ['Diretoria', 'Admin'])


class AssistenteCatalogoView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if _empresa(request) is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        ativo = vender_habilitado(_empresa(request))
        comandos = [
            serializar_comando(item, vender_ativo=ativo)
            for item in comandos_visiveis(request.user)
        ]
        return Response({'comandos': comandos, 'vender_habilitado': ativo})


class AssistenteExecutarView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        texto = ''
        if isinstance(request.data, dict):
            texto = str(request.data.get('texto') or '').strip()
        if not texto:
            return Response({'detail': 'Informe o texto da consulta.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(texto) > 500:
            return Response({'detail': 'Texto longo demais.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            codigo, corpo = executar(_empresa(request), request.user, texto)
        except AssistenteErro as exc:
            return Response({'detail': exc.mensagem}, status=exc.status)
        return Response(corpo, status=codigo)


class AssistenteJobView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, job_id: int):
        empresa = _empresa(request)
        if empresa is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        job = AssistenteJob.objects.filter(pk=job_id, empresa=empresa).first()
        if job is None:
            return Response({'detail': 'Consulta não encontrada.'}, status=status.HTTP_404_NOT_FOUND)
        if job.usuario_id != request.user.id and not _admin_tenant(request.user):
            return Response({'detail': 'Consulta não encontrada.'}, status=status.HTTP_404_NOT_FOUND)
        return Response({
            'id': job.id,
            'comando': job.comando,
            'status': job.status,
            'parametros': job.parametros_mascarados,
            'resultado': job.resultado if job.status in (
                AssistenteJob.STATUS_CONCLUIDO,
                AssistenteJob.STATUS_ERRO,
            ) else {},
            'erro': job.erro_msg,
            'criado_em': job.criado_em.isoformat(),
            'concluido_em': job.concluido_em.isoformat() if job.concluido_em else None,
        })


class AssistenteHistoricoView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        empresa = _empresa(request)
        if empresa is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            pagina = max(int(request.query_params.get('page') or 1), 1)
        except (TypeError, ValueError):
            pagina = 1
        tamanho = 30
        qs = (
            AssistenteMensagem.objects.filter(empresa=empresa, usuario=request.user)
            .select_related('job')
            .order_by('-criado_em')
        )
        total = qs.count()
        inicio = (pagina - 1) * tamanho
        itens = []
        for msg in qs[inicio:inicio + tamanho]:
            itens.append({
                'id': msg.id,
                'papel': msg.papel,
                'comando': msg.comando,
                'texto': msg.texto_usuario,
                'resposta': msg.resposta_estruturada,
                'job_id': msg.job_id,
                'job_status': msg.job.status if msg.job_id else None,
                'criado_em': msg.criado_em.isoformat(),
            })
        return Response({'itens': itens, 'page': pagina, 'total': total})

    def delete(self, request):
        empresa = _empresa(request)
        if empresa is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        AssistenteMensagem.objects.filter(empresa=empresa, usuario=request.user).delete()
        AssistenteJob.objects.filter(empresa=empresa, usuario=request.user).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AssistenteApoiaDownloadView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, arquivo_id: int):
        empresa = _empresa(request)
        if empresa is None:
            return Response({'detail': 'Empresa não identificada.'}, status=status.HTTP_400_BAD_REQUEST)
        arquivo = FhubApoia.objects.filter(pk=arquivo_id, empresa=empresa, ativo=True).first()
        if arquivo is None or not fhub_apoia_disponivel(arquivo):
            return Response({'detail': 'Arquivo não encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        try:
            resposta = resposta_download(arquivo)
        except FileNotFoundError:
            return Response({'detail': 'Arquivo não encontrado.'}, status=status.HTTP_404_NOT_FOUND)
        except Exception:
            return Response({'detail': 'Não foi possível baixar o arquivo.'}, status=status.HTTP_502_BAD_GATEWAY)
        registrar_download(arquivo, request.user, empresa.id)
        return resposta
