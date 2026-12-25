"""Endpoints de telefonia exclusivos do Platform Admin.

Nunca devolve Auth Token, API Key Secret nem valores criptografados.
"""
from __future__ import annotations

from rest_framework.permissions import IsAuthenticated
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
from tenants.models import Empresa
from tenants.platform_permissions import IsPlatformAdmin


def _resolver_empresa(tenant_ref: str):
    ref = str(tenant_ref or "").strip()
    if not ref:
        return None
    if ref.isdigit():
        return Empresa.objects.filter(pk=int(ref)).first()
    return Empresa.objects.filter(slug=ref).first()


class PlatformTenantTelefoniaView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def get(self, request, tenant_ref: str):
        empresa = _resolver_empresa(tenant_ref)
        if empresa is None:
            return Response({"detail": "Empresa não encontrada."}, status=404)
        cfg = EmpresaTelefoniaConfig.all_objects.filter(empresa_id=empresa.id).first()
        return Response(serializar_config(cfg, empresa.id, incluir_auditoria=True))

    def put(self, request, tenant_ref: str):
        empresa = _resolver_empresa(tenant_ref)
        if empresa is None:
            return Response({"detail": "Empresa não encontrada."}, status=404)
        data = request.data if isinstance(request.data, dict) else {}
        try:
            payload = salvar_config(
                empresa=empresa,
                data=data,
                usuario=request.user,
                origem="platform",
                permitir_governanca=True,
            )
        except TelefoniaErro as exc:
            return resposta_erro(exc)
        dumped = str(payload)
        for chave in (
            "twilio_auth_token",
            "twilio_api_key_secret",
            "zenvia_access_token",
            "sonax_token",
        ):
            valor = data.get(chave)
            if valor and str(valor) in dumped:
                return Response(
                    {"detail": "Resposta bloqueada para evitar vazamento de credencial."},
                    status=500,
                )
        return Response(payload)


class PlatformTenantTelefoniaTesteView(APIView):
    permission_classes = [IsAuthenticated, IsPlatformAdmin]

    def post(self, request, tenant_ref: str):
        empresa = _resolver_empresa(tenant_ref)
        if empresa is None:
            return Response({"detail": "Empresa não encontrada."}, status=404)
        cfg = EmpresaTelefoniaConfig.all_objects.filter(empresa_id=empresa.id).first()
        resultado = testar_config(empresa, cfg)
        dumped = str(resultado)
        if cfg is not None:
            for enc in (
                cfg.twilio_auth_token_enc,
                cfg.twilio_api_key_secret_enc,
                cfg.zenvia_access_token_enc,
                cfg.sonax_token_enc,
            ):
                if enc and enc in dumped:
                    return Response(
                        {"detail": "Resposta bloqueada para evitar vazamento de credencial."},
                        status=500,
                    )
        return Response(resultado)
