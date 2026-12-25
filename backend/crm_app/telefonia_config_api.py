"""CRUD administrativo da configuração de telefonia do tenant.

Nunca devolve Auth Token, API Key Secret nem valores criptografados.
"""
from __future__ import annotations

import re

from django.core.exceptions import ValidationError
from rest_framework import permissions, status
from rest_framework.response import Response
from rest_framework.views import APIView

from crm_app.models import EmpresaTelefoniaConfig
from crm_app.services.telefonia.config_resolver import TWILIO_EDGES_PERMITIDOS
from crm_app.services.telefonia.crypto import encrypt_secret
from crm_app.services.telefonia.request_empresa import empresa_da_request

_EDGE_RE = re.compile(r"^[a-z0-9-]+$")
_GRUPOS_ADMIN = ("Diretoria", "Admin")


def _is_admin(user) -> bool:
    if not user or not getattr(user, "is_authenticated", False):
        return False
    return user.is_superuser or user.groups.filter(name__in=_GRUPOS_ADMIN).exists()


def _serialize(cfg: EmpresaTelefoniaConfig | None, empresa_id: int) -> dict:
    if cfg is None:
        return {
            "empresa_id": empresa_id,
            "provedor": "desativado",
            "ativo": False,
            "caller_id_e164": "",
            "twilio_account_sid": "",
            "twilio_api_key_sid": "",
            "twilio_twiml_app_sid": "",
            "twilio_edge": "sao-paulo",
            "twilio_dual_channel": True,
            "twilio_apagar_apos_r2": False,
            "has_auth_token": False,
            "has_api_key_secret": False,
            "has_zenvia_access_token": False,
            "has_sonax_token": False,
        }
    return {
        "empresa_id": cfg.empresa_id,
        "provedor": cfg.provedor,
        "ativo": bool(cfg.ativo),
        "caller_id_e164": cfg.caller_id_e164 or "",
        "twilio_account_sid": cfg.twilio_account_sid or "",
        "twilio_api_key_sid": cfg.twilio_api_key_sid or "",
        "twilio_twiml_app_sid": cfg.twilio_twiml_app_sid or "",
        "twilio_edge": cfg.twilio_edge or "sao-paulo",
        "twilio_dual_channel": bool(cfg.twilio_dual_channel),
        "twilio_apagar_apos_r2": bool(cfg.twilio_apagar_apos_r2),
        "has_auth_token": bool(cfg.twilio_auth_token_enc),
        "has_api_key_secret": bool(cfg.twilio_api_key_secret_enc),
        "has_zenvia_access_token": bool(cfg.zenvia_access_token_enc),
        "has_sonax_token": bool(cfg.sonax_token_enc),
    }


class EmpresaTelefoniaConfigView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        if not _is_admin(request.user):
            return Response({"detail": "Permissão negada."}, status=status.HTTP_403_FORBIDDEN)
        empresa = empresa_da_request(request)
        if empresa is None:
            return Response({"detail": "Empresa não identificada."}, status=status.HTTP_400_BAD_REQUEST)
        cfg = EmpresaTelefoniaConfig.objects.filter(empresa_id=empresa.id).first()
        return Response(_serialize(cfg, empresa.id))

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

        data = request.data if isinstance(request.data, dict) else {}
        cfg, _created = EmpresaTelefoniaConfig.objects.get_or_create(
            empresa=empresa,
            defaults={"empresa": empresa, "provedor": "desativado", "ativo": False},
        )

        if "provedor" in data:
            provedor = str(data.get("provedor") or "").strip().lower()
            allowed = {c[0] for c in EmpresaTelefoniaConfig.PROVEDOR_CHOICES}
            if provedor not in allowed:
                return Response({"detail": "Provedor inválido."}, status=status.HTTP_400_BAD_REQUEST)
            cfg.provedor = provedor
        if "ativo" in data:
            cfg.ativo = bool(data.get("ativo"))
        if "caller_id_e164" in data:
            cfg.caller_id_e164 = str(data.get("caller_id_e164") or "").strip()
        if "twilio_account_sid" in data:
            cfg.twilio_account_sid = str(data.get("twilio_account_sid") or "").strip()
        if "twilio_api_key_sid" in data:
            cfg.twilio_api_key_sid = str(data.get("twilio_api_key_sid") or "").strip()
        if "twilio_twiml_app_sid" in data:
            cfg.twilio_twiml_app_sid = str(data.get("twilio_twiml_app_sid") or "").strip()
        if "twilio_edge" in data:
            edge = str(data.get("twilio_edge") or "sao-paulo").strip().lower()
            if not _EDGE_RE.match(edge) or edge not in TWILIO_EDGES_PERMITIDOS:
                return Response({"detail": "Edge Twilio inválido."}, status=status.HTTP_400_BAD_REQUEST)
            cfg.twilio_edge = edge
        if "twilio_dual_channel" in data:
            cfg.twilio_dual_channel = bool(data.get("twilio_dual_channel"))
        if "twilio_apagar_apos_r2" in data:
            cfg.twilio_apagar_apos_r2 = bool(data.get("twilio_apagar_apos_r2"))

        try:
            if data.get("twilio_auth_token"):
                cfg.twilio_auth_token_enc = encrypt_secret(str(data.get("twilio_auth_token")))
            if data.get("twilio_api_key_secret"):
                cfg.twilio_api_key_secret_enc = encrypt_secret(str(data.get("twilio_api_key_secret")))
            if data.get("zenvia_access_token"):
                cfg.zenvia_access_token_enc = encrypt_secret(str(data.get("zenvia_access_token")))
            if data.get("sonax_token"):
                cfg.sonax_token_enc = encrypt_secret(str(data.get("sonax_token")))
        except Exception:
            return Response(
                {"detail": "Não foi possível proteger as credenciais de telefonia."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        try:
            cfg.full_clean()
        except ValidationError as exc:
            return Response({"detail": exc.message_dict}, status=status.HTTP_400_BAD_REQUEST)

        cfg.save()
        payload = _serialize(cfg, empresa.id)
        dumped = str(payload)
        for leaked in (
            data.get("twilio_auth_token"),
            data.get("twilio_api_key_secret"),
            data.get("zenvia_access_token"),
            data.get("sonax_token"),
            cfg.twilio_auth_token_enc,
            cfg.twilio_api_key_secret_enc,
        ):
            if leaked and str(leaked) in dumped:
                return Response(
                    {"detail": "Resposta bloqueada para evitar vazamento de credencial."},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )
        return Response(payload)
