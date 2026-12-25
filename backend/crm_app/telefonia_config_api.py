"""CRUD administrativo da configuração de telefonia do tenant.

Nunca devolve Auth Token, API Key Secret nem valores criptografados.
"""
from __future__ import annotations

from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from crm_app.models import EmpresaTelefoniaConfig
from crm_app.services.telefonia.hibrido import (
    TelefoniaErro,
    resposta_erro,
    salvar_config,
    serializar_config,
    testar_config,
)
from crm_app.services.telefonia.request_empresa import empresa_da_request

_GRUPOS_ADMIN = ("Diretoria", "Admin")


def _is_admin(user) -> bool:
    if not user or not getattr(user, "is_authenticated", False):
        return False
    return user.is_superuser or user.groups.filter(name__in=_GRUPOS_ADMIN).exists()


def _payload_sem_vazamento(payload: dict, data: dict, cfg: EmpresaTelefoniaConfig | None) -> bool:
    dumped = str(payload)
    candidatos = []
    if isinstance(data, dict):
        candidatos.extend(
            [
                data.get("twilio_auth_token"),
                data.get("twilio_api_key_secret"),
                data.get("zenvia_access_token"),
                data.get("sonax_token"),
            ]
        )
    if cfg is not None:
        candidatos.extend(
            [
                cfg.twilio_auth_token_enc,
                cfg.twilio_api_key_secret_enc,
                cfg.zenvia_access_token_enc,
                cfg.sonax_token_enc,
            ]
        )
    return not any(valor and str(valor) in dumped for valor in candidatos)


class EmpresaTelefoniaConfigView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not _is_admin(request.user):
            return Response({"detail": "Permissão negada."}, status=status.HTTP_403_FORBIDDEN)
        empresa = empresa_da_request(request)
        if empresa is None:
            return Response({"detail": "Empresa não identificada."}, status=status.HTTP_400_BAD_REQUEST)
        cfg = EmpresaTelefoniaConfig.all_objects.filter(empresa_id=empresa.id).first()
        return Response(serializar_config(cfg, empresa.id))

    def put(self, request):
        return self._salvar(request)

    def patch(self, request):
        return self._salvar(request)

    def _salvar(self, request):
        if not _is_admin(request.user):
            return Response({"detail": "Permissão negada."}, status=status.HTTP_403_FORBIDDEN)
        empresa = empresa_da_request(request)
        if empresa is None:
            return Response({"detail": "Empresa não identificada."}, status=status.HTTP_400_BAD_REQUEST)

        cfg = EmpresaTelefoniaConfig.all_objects.filter(empresa_id=empresa.id).first()
        modo = (cfg.modo_conta if cfg else "fhub_gerenciado") or "fhub_gerenciado"
        pode_editar = bool(cfg and cfg.permitir_cliente_editar and modo == "byoc")
        if not pode_editar:
            return Response(
                {"detail": "A telefonia desta empresa é gerenciada pelo Fhub."},
                status=status.HTTP_403_FORBIDDEN,
            )

        data = request.data if isinstance(request.data, dict) else {}
        try:
            payload = salvar_config(
                empresa=empresa,
                data=data,
                usuario=request.user,
                origem="tenant",
                permitir_governanca=False,
            )
        except TelefoniaErro as exc:
            return resposta_erro(exc)

        cfg = EmpresaTelefoniaConfig.all_objects.filter(empresa_id=empresa.id).first()
        if not _payload_sem_vazamento(payload, data, cfg):
            return Response(
                {"detail": "Resposta bloqueada para evitar vazamento de credencial."},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )
        return Response(payload)


class EmpresaTelefoniaTesteView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if not _is_admin(request.user):
            return Response({"detail": "Permissão negada."}, status=status.HTTP_403_FORBIDDEN)
        empresa = empresa_da_request(request)
        if empresa is None:
            return Response({"detail": "Empresa não identificada."}, status=status.HTTP_400_BAD_REQUEST)
        cfg = EmpresaTelefoniaConfig.all_objects.filter(empresa_id=empresa.id).first()
        modo = (cfg.modo_conta if cfg else "fhub_gerenciado") or "fhub_gerenciado"
        pode_editar = bool(cfg and cfg.permitir_cliente_editar and modo == "byoc")
        if not pode_editar:
            return Response(
                {"detail": "A telefonia desta empresa é gerenciada pelo Fhub."},
                status=status.HTTP_403_FORBIDDEN,
            )
        return Response(testar_config(empresa, cfg))
