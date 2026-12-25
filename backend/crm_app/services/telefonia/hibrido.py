"""Governança híbrida de telefonia: serialização pública, gravação e teste read-only.

Nunca devolve nem registra segredos em texto puro.
"""
from __future__ import annotations

import logging
import re
from typing import Any, Optional

from django.conf import settings
from django.core.exceptions import ImproperlyConfigured, ValidationError
from django.utils import timezone

from crm_app.models import AuditoriaLigacao, EmpresaTelefoniaAuditoria, EmpresaTelefoniaConfig
from crm_app.services.telefonia.config_resolver import TWILIO_EDGES_PERMITIDOS
from crm_app.services.telefonia.crypto import encrypt_secret
from crm_app.services.telefonia.phones import e164_autorizado

logger = logging.getLogger(__name__)

PROVEDORES_VALIDOS = ("desativado", "twilio", "zenvia", "sonax")
MODOS_VALIDOS = ("fhub_gerenciado", "byoc")
STATUS_CHAMADA_ATIVA = ("INICIADA", "CHAMANDO", "EM_ANDAMENTO")
_EDGE_RE = re.compile(r"^[a-z0-9-]+$")

CAMPOS_PUBLICOS = (
    "provedor",
    "ativo",
    "modo_conta",
    "permitir_cliente_editar",
    "provedores_permitidos",
    "caller_id_e164",
    "twilio_account_sid",
    "twilio_api_key_sid",
    "twilio_twiml_app_sid",
    "twilio_edge",
    "twilio_dual_channel",
    "twilio_apagar_apos_r2",
)

SEGREDOS = {
    "twilio_auth_token": ("twilio_auth_token_enc", "limpar_twilio_auth_token"),
    "twilio_api_key_secret": ("twilio_api_key_secret_enc", "limpar_twilio_api_key_secret"),
    "zenvia_access_token": ("zenvia_access_token_enc", "limpar_zenvia_access_token"),
    "sonax_token": ("sonax_token_enc", "limpar_sonax_token"),
}


class TelefoniaErro(Exception):
    def __init__(self, detail, http_status: int, extra: Optional[dict] = None):
        super().__init__(str(detail))
        self.detail = detail
        self.http_status = http_status
        self.extra = extra or {}


def fernet_key_configurada() -> bool:
    return bool(str(getattr(settings, "TELEFONIA_FERNET_KEY", "") or "").strip())


def provedores_efetivos(cfg: Optional[EmpresaTelefoniaConfig]) -> list[str]:
    if cfg is None:
        return ["desativado"]
    brutos = cfg.provedores_permitidos if isinstance(cfg.provedores_permitidos, list) else []
    limpos = []
    for item in brutos:
        valor = str(item or "").strip().lower()
        if valor in PROVEDORES_VALIDOS and valor not in limpos:
            limpos.append(valor)
    if limpos:
        if "desativado" not in limpos:
            limpos.insert(0, "desativado")
        return limpos
    atual = str(cfg.provedor or "desativado").strip().lower()
    saida = ["desativado"]
    if atual in PROVEDORES_VALIDOS and atual != "desativado":
        saida.append(atual)
    return saida


def chamadas_ativas_count(empresa_id: int) -> int:
    return AuditoriaLigacao.all_objects.filter(
        empresa_id=empresa_id,
        status__in=STATUS_CHAMADA_ATIVA,
    ).count()


def _has_flags(cfg: Optional[EmpresaTelefoniaConfig]) -> dict:
    if cfg is None:
        return {
            "has_auth_token": False,
            "has_api_key_secret": False,
            "has_zenvia_access_token": False,
            "has_sonax_token": False,
        }
    return {
        "has_auth_token": bool(cfg.twilio_auth_token_enc),
        "has_api_key_secret": bool(cfg.twilio_api_key_secret_enc),
        "has_zenvia_access_token": bool(cfg.zenvia_access_token_enc),
        "has_sonax_token": bool(cfg.sonax_token_enc),
    }


def serializar_config(cfg: Optional[EmpresaTelefoniaConfig], empresa_id: int, *, incluir_auditoria: bool = False) -> dict:
    base = {
        "empresa_id": empresa_id,
        "provedor": "desativado",
        "ativo": False,
        "modo_conta": "fhub_gerenciado",
        "permitir_cliente_editar": False,
        "provedores_permitidos": ["desativado"],
        "caller_id_e164": "",
        "twilio_account_sid": "",
        "twilio_api_key_sid": "",
        "twilio_twiml_app_sid": "",
        "twilio_edge": "sao-paulo",
        "twilio_dual_channel": True,
        "twilio_apagar_apos_r2": False,
        "ultimo_teste_ok_em": None,
        "ultimo_teste_status": "",
        "fernet_key_configurada": fernet_key_configurada(),
        "chamadas_ativas_count": chamadas_ativas_count(empresa_id),
    }
    base.update(_has_flags(cfg))
    if cfg is not None:
        base.update(
            {
                "empresa_id": cfg.empresa_id,
                "provedor": cfg.provedor,
                "ativo": bool(cfg.ativo),
                "modo_conta": cfg.modo_conta or "fhub_gerenciado",
                "permitir_cliente_editar": bool(cfg.permitir_cliente_editar) and cfg.modo_conta == "byoc",
                "provedores_permitidos": provedores_efetivos(cfg),
                "caller_id_e164": cfg.caller_id_e164 or "",
                "twilio_account_sid": cfg.twilio_account_sid or "",
                "twilio_api_key_sid": cfg.twilio_api_key_sid or "",
                "twilio_twiml_app_sid": cfg.twilio_twiml_app_sid or "",
                "twilio_edge": cfg.twilio_edge or "sao-paulo",
                "twilio_dual_channel": bool(cfg.twilio_dual_channel),
                "twilio_apagar_apos_r2": bool(cfg.twilio_apagar_apos_r2),
                "ultimo_teste_ok_em": cfg.ultimo_teste_ok_em.isoformat() if cfg.ultimo_teste_ok_em else None,
                "ultimo_teste_status": cfg.ultimo_teste_status or "",
            }
        )
    if incluir_auditoria:
        eventos = (
            EmpresaTelefoniaAuditoria.all_objects.filter(empresa_id=empresa_id)
            .order_by("-criado_em", "-id")[:10]
        )
        base["auditoria"] = [
            {
                "id": ev.id,
                "origem": ev.origem,
                "usuario_id": ev.usuario_id,
                "alteracoes": ev.alteracoes or {},
                "criado_em": ev.criado_em.isoformat() if ev.criado_em else None,
            }
            for ev in eventos
        ]
    return base


def _snapshot(cfg: EmpresaTelefoniaConfig) -> dict:
    dados = {campo: getattr(cfg, campo) for campo in CAMPOS_PUBLICOS}
    dados["provedores_permitidos"] = list(cfg.provedores_permitidos or [])
    dados.update(_has_flags(cfg))
    return dados


def _bool(valor: Any) -> bool:
    if isinstance(valor, bool):
        return valor
    if isinstance(valor, str):
        return valor.strip().lower() in {"1", "true", "sim", "yes"}
    return bool(valor)


def _obter_ou_criar(empresa) -> EmpresaTelefoniaConfig:
    cfg = EmpresaTelefoniaConfig.all_objects.filter(empresa_id=empresa.id).first()
    if cfg is not None:
        return cfg
    return EmpresaTelefoniaConfig.all_objects.create(
        empresa=empresa,
        provedor="desativado",
        ativo=False,
        modo_conta="fhub_gerenciado",
        permitir_cliente_editar=False,
    )


def _segredo_presente(cfg: EmpresaTelefoniaConfig, campo_enc: str, data: dict, campo_claro: str, flag_limpar: str) -> bool:
    if _bool(data.get(flag_limpar)):
        return False
    enviado = data.get(campo_claro)
    if enviado not in (None, ""):
        return True
    return bool(getattr(cfg, campo_enc))


def validar_ativacao(cfg: EmpresaTelefoniaConfig, data: dict) -> None:
    if not cfg.ativo or cfg.provedor == "desativado":
        return
    if cfg.provedor == "twilio":
        faltando = []
        if not (cfg.twilio_account_sid or "").strip():
            faltando.append("twilio_account_sid")
        if not (cfg.twilio_api_key_sid or "").strip():
            faltando.append("twilio_api_key_sid")
        if not (cfg.twilio_twiml_app_sid or "").strip():
            faltando.append("twilio_twiml_app_sid")
        if not _segredo_presente(cfg, "twilio_auth_token_enc", data, "twilio_auth_token", "limpar_twilio_auth_token"):
            faltando.append("twilio_auth_token")
        if not _segredo_presente(cfg, "twilio_api_key_secret_enc", data, "twilio_api_key_secret", "limpar_twilio_api_key_secret"):
            faltando.append("twilio_api_key_secret")
        if faltando:
            raise TelefoniaErro("Credenciais Twilio incompletas para ativar a telefonia.", 400)
        try:
            cfg.caller_id_e164 = e164_autorizado(cfg.caller_id_e164)
        except ValueError as exc:
            raise TelefoniaErro(str(exc), 400) from exc
        edge = str(cfg.twilio_edge or "").strip().lower()
        if edge not in TWILIO_EDGES_PERMITIDOS or not _EDGE_RE.match(edge):
            raise TelefoniaErro("Edge Twilio inválido.", 400)
        cfg.twilio_edge = edge
        return
    if cfg.provedor == "zenvia":
        if not _segredo_presente(cfg, "zenvia_access_token_enc", data, "zenvia_access_token", "limpar_zenvia_access_token"):
            raise TelefoniaErro("Token Zenvia obrigatório para ativar a telefonia.", 400)
        return
    if cfg.provedor == "sonax":
        if not _segredo_presente(cfg, "sonax_token_enc", data, "sonax_token", "limpar_sonax_token"):
            raise TelefoniaErro("Token Sonax obrigatório para ativar a telefonia.", 400)


def _aplicar_segredos(cfg: EmpresaTelefoniaConfig, data: dict, marcadores: dict) -> None:
    precisa_chave = False
    for campo_claro, (campo_enc, flag_limpar) in SEGREDOS.items():
        if _bool(data.get(flag_limpar)):
            if getattr(cfg, campo_enc):
                marcadores[campo_claro] = "[removido]"
            setattr(cfg, campo_enc, "")
            continue
        if campo_claro not in data:
            continue
        valor = data.get(campo_claro)
        if valor in (None, ""):
            continue
        precisa_chave = True
        marcadores[campo_claro] = "[atualizado]"
        try:
            setattr(cfg, campo_enc, encrypt_secret(str(valor)))
        except ImproperlyConfigured as exc:
            raise TelefoniaErro(
                "TELEFONIA_FERNET_KEY ausente ou inválida. Não foi possível salvar o segredo.",
                503,
            ) from exc
        except Exception as exc:
            logger.warning("Falha ao proteger credencial de telefonia (valor omitido).")
            raise TelefoniaErro("Não foi possível proteger as credenciais de telefonia.", 503) from exc
    if precisa_chave and not fernet_key_configurada():
        raise TelefoniaErro(
            "TELEFONIA_FERNET_KEY ausente ou inválida. Não foi possível salvar o segredo.",
            503,
        )


def salvar_config(
    *,
    empresa,
    data: dict,
    usuario,
    origem: str,
    permitir_governanca: bool,
) -> dict:
    if not isinstance(data, dict):
        data = {}
    cfg = _obter_ou_criar(empresa)
    antes = _snapshot(cfg)
    provedor_antes = cfg.provedor
    ativo_antes = bool(cfg.ativo)

    if "provedor" in data:
        provedor = str(data.get("provedor") or "").strip().lower()
        if provedor not in PROVEDORES_VALIDOS:
            raise TelefoniaErro("Provedor inválido.", 400)
        if not permitir_governanca:
            permitidos = set(provedores_efetivos(cfg))
            permitidos.add("desativado")
            if provedor not in permitidos:
                raise TelefoniaErro("Provedor não permitido para esta empresa.", 403)
        cfg.provedor = provedor
    if "ativo" in data:
        cfg.ativo = _bool(data.get("ativo"))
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
            raise TelefoniaErro("Edge Twilio inválido.", 400)
        cfg.twilio_edge = edge
    if "twilio_dual_channel" in data:
        cfg.twilio_dual_channel = _bool(data.get("twilio_dual_channel"))
    if "twilio_apagar_apos_r2" in data:
        cfg.twilio_apagar_apos_r2 = _bool(data.get("twilio_apagar_apos_r2"))

    if permitir_governanca:
        if "modo_conta" in data:
            modo = str(data.get("modo_conta") or "").strip().lower()
            if modo not in MODOS_VALIDOS:
                raise TelefoniaErro("Modo de conta inválido.", 400)
            cfg.modo_conta = modo
        if "permitir_cliente_editar" in data:
            cfg.permitir_cliente_editar = _bool(data.get("permitir_cliente_editar"))
        if "provedores_permitidos" in data:
            brutos = data.get("provedores_permitidos") or []
            if not isinstance(brutos, list):
                raise TelefoniaErro("provedores_permitidos deve ser uma lista.", 400)
            cfg.provedores_permitidos = brutos

    if cfg.modo_conta == "fhub_gerenciado":
        cfg.permitir_cliente_editar = False

    troca_sensivel = (cfg.provedor != provedor_antes) or (ativo_antes and not cfg.ativo)
    ativas = chamadas_ativas_count(empresa.id)
    if troca_sensivel and ativas > 0 and not _bool(data.get("confirmar_troca_com_chamada_ativa")):
        raise TelefoniaErro(
            "Existem chamadas ativas. Confirme a troca de provedor ou a desativação.",
            409,
            {"chamadas_ativas_count": ativas},
        )

    marcadores: dict = {}
    _aplicar_segredos(cfg, data, marcadores)
    validar_ativacao(cfg, data)
    cfg.atualizado_por = usuario if getattr(usuario, "is_authenticated", False) else None
    try:
        cfg.full_clean()
    except ValidationError as exc:
        raise TelefoniaErro(exc.message_dict, 400) from exc
    cfg.save()

    depois = _snapshot(cfg)
    alteracoes = {"antes": {}, "depois": {}}
    for campo in CAMPOS_PUBLICOS:
        if antes.get(campo) != depois.get(campo):
            alteracoes["antes"][campo] = antes.get(campo)
            alteracoes["depois"][campo] = depois.get(campo)
    for campo, marcador in marcadores.items():
        alteracoes["antes"][campo] = "[definido]" if antes.get(
            {
                "twilio_auth_token": "has_auth_token",
                "twilio_api_key_secret": "has_api_key_secret",
                "zenvia_access_token": "has_zenvia_access_token",
                "sonax_token": "has_sonax_token",
            }[campo]
        ) else "[vazio]"
        alteracoes["depois"][campo] = marcador

    if alteracoes["antes"] or alteracoes["depois"]:
        EmpresaTelefoniaAuditoria.all_objects.create(
            empresa=empresa,
            usuario=cfg.atualizado_por,
            origem=origem,
            alteracoes=alteracoes,
        )
    return serializar_config(cfg, empresa.id, incluir_auditoria=(origem == "platform"))


def _mensagem_twilio_ok() -> str:
    return "Credenciais Twilio válidas."


def testar_config(empresa, cfg: Optional[EmpresaTelefoniaConfig]) -> dict:
    provedor = (cfg.provedor if cfg else "desativado") or "desativado"
    if cfg is None or not cfg.ativo or provedor == "desativado":
        ok = True
        mensagem = "Telefonia desativada para esta empresa."
        if cfg is not None:
            cfg.ultimo_teste_status = mensagem[:160]
            cfg.ultimo_teste_ok_em = timezone.now()
            cfg.save(update_fields=["ultimo_teste_status", "ultimo_teste_ok_em", "atualizado_em"])
        return {"ok": ok, "mensagem": mensagem, "provedor": "desativado"}

    ok = False
    mensagem = "Não foi possível validar as credenciais."
    try:
        if provedor == "twilio":
            from crm_app.services.telefonia.crypto import decrypt_secret
            from twilio.rest import Client

            account_sid = (cfg.twilio_account_sid or "").strip()
            api_key = (cfg.twilio_api_key_sid or "").strip()
            api_secret = decrypt_secret(cfg.twilio_api_key_secret_enc)
            auth_token = decrypt_secret(cfg.twilio_auth_token_enc)
            twiml = (cfg.twilio_twiml_app_sid or "").strip()
            if not account_sid or not twiml:
                raise ValueError("Account SID e TwiML App SID são obrigatórios.")
            if api_key and api_secret:
                client = Client(api_key, api_secret, account_sid)
            elif auth_token:
                client = Client(account_sid, auth_token)
            else:
                raise ValueError("Informe API Key ou Auth Token para testar a Twilio.")
            client.api.accounts(account_sid).fetch()
            ok = True
            mensagem = _mensagem_twilio_ok()
        elif provedor == "zenvia":
            from crm_app.services.telefonia.crypto import decrypt_secret

            token = decrypt_secret(cfg.zenvia_access_token_enc)
            if not token or len(token) < 8:
                raise ValueError("Token Zenvia ausente ou em formato inválido.")
            ok = True
            mensagem = "Token Zenvia presente e com formato válido. Nenhuma chamada foi disparada."
        elif provedor == "sonax":
            from crm_app.services.telefonia.crypto import decrypt_secret

            token = decrypt_secret(cfg.sonax_token_enc)
            if not token or len(token) < 8:
                raise ValueError("Token Sonax ausente ou em formato inválido.")
            ok = True
            mensagem = "Token Sonax presente e com formato válido. Nenhuma chamada foi disparada."
        else:
            raise ValueError("Provedor inválido.")
    except ValueError as exc:
        ok = False
        mensagem = str(exc)
    except Exception:
        logger.warning("Teste de telefonia falhou. empresa_id=%s provedor=%s", empresa.id, provedor)
        ok = False
        mensagem = "Falha ao autenticar no provedor. Verifique as credenciais."

    if cfg is not None:
        cfg.ultimo_teste_status = mensagem[:160]
        if ok:
            cfg.ultimo_teste_ok_em = timezone.now()
            cfg.save(update_fields=["ultimo_teste_status", "ultimo_teste_ok_em", "atualizado_em"])
        else:
            cfg.save(update_fields=["ultimo_teste_status", "atualizado_em"])
    return {"ok": ok, "mensagem": mensagem, "provedor": provedor}


def resposta_erro(exc: TelefoniaErro):
    from rest_framework.response import Response

    corpo = {"detail": exc.detail}
    corpo.update(exc.extra)
    return Response(corpo, status=exc.http_status)
