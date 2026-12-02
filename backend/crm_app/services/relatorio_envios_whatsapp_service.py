"""
Relatório completo de envios WhatsApp dos canais #194 (cliente) e #247 (funil).

Consolida:
  - MensagemWhatsAppAtendimento (#194 cliente + espelho #247 funil)
  - FunilTemplateEnvio (#247 Interesse/Churn/Bio)
  - MailingEnvio (#247 mailing)
"""
from __future__ import annotations

import csv
import io
import logging
from datetime import date, datetime, timedelta
from typing import Any, Iterable

from django.conf import settings
from django.core.cache import cache
from django.core.mail import EmailMultiAlternatives
from django.db.models import Count, Q
from django.utils import timezone
from django.utils.html import escape

logger = logging.getLogger(__name__)

CACHE_KEY_PREFIX = "relatorio_envios_wa_email"
CANAL_194 = "194"
CANAL_247 = "247"


def _inicio_fim(data_ini: date, data_fim: date) -> tuple[datetime, datetime]:
    ini = timezone.make_aware(datetime.combine(data_ini, datetime.min.time()))
    fim = timezone.make_aware(datetime.combine(data_fim + timedelta(days=1), datetime.min.time()))
    return ini, fim


def _fmt_dt(valor: datetime | None) -> str:
    if not valor:
        return "—"
    local = timezone.localtime(valor) if timezone.is_aware(valor) else valor
    return local.strftime("%d/%m/%Y %H:%M")


def coletar_envios(
    *,
    data_inicio: date | None = None,
    data_fim: date | None = None,
) -> dict[str, Any]:
    """Lista unificada de envios #194 e #247 no período (padrão: ontem)."""
    from crm_app.models import (
        FunilTemplateEnvio,
        MailingEnvio,
        MensagemWhatsAppAtendimento,
        WhatsAppChannel,
    )

    hoje = timezone.localdate()
    fim = data_fim or (hoje - timedelta(days=1))
    ini = data_inicio or fim
    if fim < ini:
        ini, fim = fim, ini
    dt_ini, dt_fim = _inicio_fim(ini, fim)

    canais = {
        c.role: c
        for c in WhatsAppChannel.objects.filter(
            role__in=[WhatsAppChannel.ROLE_CLIENTE, WhatsAppChannel.ROLE_FUNIL]
        )
    }
    id_194 = (getattr(settings, "WHATSATENDE_WHATSAPP_ID_B", "") or "").strip() or CANAL_194
    id_247 = (getattr(settings, "WHATSATENDE_WHATSAPP_ID_FUNIL", "") or "").strip() or CANAL_247

    linhas: list[dict[str, Any]] = []

    # #194 — saídas no canal cliente
    qs_194 = (
        MensagemWhatsAppAtendimento.objects.filter(
            direcao=MensagemWhatsAppAtendimento.DIRECAO_SAIDA,
            data_hora__gte=dt_ini,
            data_hora__lt=dt_fim,
        )
        .filter(
            Q(conversa__channel__role=WhatsAppChannel.ROLE_CLIENTE)
            | Q(conversa__channel__whatsapp_id=id_194)
            | Q(conversa__isnull=True, origem=MensagemWhatsAppAtendimento.ORIGEM_CRM)
        )
        .exclude(origem=MensagemWhatsAppAtendimento.ORIGEM_FUNIL)
        .select_related("enviado_por", "conversa", "conversa__channel")
        .order_by("data_hora")
    )
    for m in qs_194.iterator(chunk_size=500):
        linhas.append(
            {
                "canal": CANAL_194,
                "fonte": "atendimento",
                "quando": m.data_hora,
                "telefone": m.telefone or "",
                "template": m.template_name or "",
                "tipo": m.tipo or "",
                "origem": m.origem or "",
                "sucesso": bool(m.sucesso),
                "status_entrega": m.status_entrega or "",
                "erro": (m.erro or "")[:300],
                "message_id": m.message_id or "",
                "operador": getattr(m.enviado_por, "username", None) or "",
                "ref": "",
                "aba": "CLIENTE",
            }
        )

    # #247 — espelho no inbox (origem FUNIL) + reply_canal funil
    qs_247_msg = (
        MensagemWhatsAppAtendimento.objects.filter(
            direcao=MensagemWhatsAppAtendimento.DIRECAO_SAIDA,
            data_hora__gte=dt_ini,
            data_hora__lt=dt_fim,
        )
        .filter(
            Q(origem=MensagemWhatsAppAtendimento.ORIGEM_FUNIL)
            | Q(conversa__channel__role=WhatsAppChannel.ROLE_FUNIL)
            | Q(conversa__channel__whatsapp_id=id_247)
            | Q(conversa__reply_canal="funil")
        )
        .select_related("enviado_por", "conversa", "conversa__channel")
        .order_by("data_hora")
    )
    vistos_mid: set[str] = set()
    for m in qs_247_msg.iterator(chunk_size=500):
        mid = (m.message_id or "").strip()
        if mid:
            vistos_mid.add(mid)
        linhas.append(
            {
                "canal": CANAL_247,
                "fonte": "atendimento_funil",
                "quando": m.data_hora,
                "telefone": m.telefone or "",
                "template": m.template_name or "",
                "tipo": m.tipo or "",
                "origem": m.origem or "",
                "sucesso": bool(m.sucesso),
                "status_entrega": m.status_entrega or "",
                "erro": (m.erro or "")[:300],
                "message_id": mid,
                "operador": getattr(m.enviado_por, "username", None) or "",
                "ref": "",
                "aba": "FUNIL",
            }
        )

    # #247 — FunilTemplateEnvio (Interesse/Churn/Bio)
    for e in (
        FunilTemplateEnvio.objects.filter(enviado_em__gte=dt_ini, enviado_em__lt=dt_fim)
        .select_related("enviado_por")
        .order_by("enviado_em")
        .iterator(chunk_size=500)
    ):
        mid = (e.message_id or "").strip()
        if mid and mid in vistos_mid:
            continue
        if mid:
            vistos_mid.add(mid)
        linhas.append(
            {
                "canal": CANAL_247,
                "fonte": "funil_template",
                "quando": e.enviado_em,
                "telefone": e.telefone or "",
                "template": e.template_nome or "",
                "tipo": "MODELO",
                "origem": "FUNIL",
                "sucesso": bool(e.sucesso),
                "status_entrega": e.status_entrega or "",
                "erro": (e.erro or "")[:300],
                "message_id": mid,
                "operador": getattr(e.enviado_por, "username", None) or "",
                "ref": e.ref_id or "",
                "aba": e.aba or "",
            }
        )

    # #247 — Mailing
    for e in (
        MailingEnvio.objects.filter(enviado_em__gte=dt_ini, enviado_em__lt=dt_fim)
        .select_related("contato")
        .order_by("enviado_em")
        .iterator(chunk_size=500)
    ):
        mid = (e.message_id or "").strip()
        if mid and mid in vistos_mid:
            continue
        if mid:
            vistos_mid.add(mid)
        contato = e.contato
        linhas.append(
            {
                "canal": CANAL_247,
                "fonte": "mailing",
                "quando": e.enviado_em,
                "telefone": getattr(contato, "telefone", "") or "",
                "template": e.template_nome or "",
                "tipo": "MODELO",
                "origem": "MAILING",
                "sucesso": bool(e.sucesso),
                "status_entrega": e.status_entrega or "",
                "erro": (e.erro or "")[:300],
                "message_id": mid,
                "operador": "",
                "ref": str(getattr(contato, "id", "") or ""),
                "aba": "MAILING",
            }
        )

    linhas.sort(key=lambda x: x["quando"] or timezone.now())

    def _resumo(canal: str) -> dict[str, Any]:
        subset = [x for x in linhas if x["canal"] == canal]
        ok = sum(1 for x in subset if x["sucesso"])
        falha = len(subset) - ok
        por_template: dict[str, int] = {}
        por_status: dict[str, int] = {}
        for x in subset:
            tpl = x["template"] or "(sem template)"
            por_template[tpl] = por_template.get(tpl, 0) + 1
            st = x["status_entrega"] or ("OK" if x["sucesso"] else "FALHA")
            por_status[st] = por_status.get(st, 0) + 1
        return {
            "total": len(subset),
            "sucesso": ok,
            "falha": falha,
            "por_template": dict(sorted(por_template.items(), key=lambda kv: (-kv[1], kv[0]))),
            "por_status": dict(sorted(por_status.items(), key=lambda kv: (-kv[1], kv[0]))),
        }

    return {
        "data_inicio": ini,
        "data_fim": fim,
        "linhas": linhas,
        "resumo_194": _resumo(CANAL_194),
        "resumo_247": _resumo(CANAL_247),
        "canais_db": {
            role: {
                "whatsapp_id": getattr(ch, "whatsapp_id", "") or "",
                "label": getattr(ch, "label", "") or "",
                "ativo": bool(getattr(ch, "ativo", False)),
            }
            for role, ch in canais.items()
        },
        "ids_config": {"194": id_194, "247": id_247},
    }


def montar_csv(relatorio: dict[str, Any]) -> bytes:
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";")
    w.writerow(
        [
            "canal",
            "fonte",
            "quando",
            "telefone",
            "template",
            "tipo",
            "origem",
            "sucesso",
            "status_entrega",
            "erro",
            "message_id",
            "operador",
            "ref",
            "aba",
        ]
    )
    for x in relatorio["linhas"]:
        w.writerow(
            [
                x["canal"],
                x["fonte"],
                _fmt_dt(x["quando"]),
                x["telefone"],
                x["template"],
                x["tipo"],
                x["origem"],
                "1" if x["sucesso"] else "0",
                x["status_entrega"],
                x["erro"],
                x["message_id"],
                x["operador"],
                x["ref"],
                x["aba"],
            ]
        )
    return buf.getvalue().encode("utf-8-sig")


def montar_texto(relatorio: dict[str, Any]) -> str:
    ini = relatorio["data_inicio"].strftime("%d/%m/%Y")
    fim = relatorio["data_fim"].strftime("%d/%m/%Y")
    r194 = relatorio["resumo_194"]
    r247 = relatorio["resumo_247"]
    linhas = [
        f"Relatório envios WhatsApp #194 / #247 — {ini} a {fim}",
        "",
        f"#194 (cliente): total {r194['total']} | ok {r194['sucesso']} | falha {r194['falha']}",
        f"#247 (funil): total {r247['total']} | ok {r247['sucesso']} | falha {r247['falha']}",
        "",
        "Top templates #194:",
    ]
    for nome, qtd in list(r194["por_template"].items())[:15]:
        linhas.append(f"  - {nome}: {qtd}")
    linhas.append("Top templates #247:")
    for nome, qtd in list(r247["por_template"].items())[:15]:
        linhas.append(f"  - {nome}: {qtd}")
    linhas.append("")
    linhas.append(f"Detalhe completo em anexo CSV ({len(relatorio['linhas'])} linhas).")
    return "\n".join(linhas)


def montar_html(relatorio: dict[str, Any]) -> str:
    ini = relatorio["data_inicio"].strftime("%d/%m/%Y")
    fim = relatorio["data_fim"].strftime("%d/%m/%Y")

    def bloco(titulo: str, resumo: dict[str, Any]) -> str:
        templates = "".join(
            f"<li>{escape(n)}: <strong>{q}</strong></li>"
            for n, q in list(resumo["por_template"].items())[:12]
        ) or "<li>Nenhum envio</li>"
        status = "".join(
            f"<li>{escape(n)}: <strong>{q}</strong></li>"
            for n, q in list(resumo["por_status"].items())[:8]
        ) or "<li>—</li>"
        return f"""
        <div style="flex:1;min-width:260px;border:1px solid #e2e8f0;border-radius:10px;padding:14px;margin:8px">
          <h3 style="margin:0 0 8px">{escape(titulo)}</h3>
          <p style="margin:0 0 10px;color:#334155">
            Total <strong>{resumo['total']}</strong> ·
            OK <strong style="color:#166534">{resumo['sucesso']}</strong> ·
            Falha <strong style="color:#b91c1c">{resumo['falha']}</strong>
          </p>
          <div style="display:flex;gap:16px;flex-wrap:wrap">
            <div><div style="font-size:12px;color:#64748b">Templates</div><ul style="margin:6px 0;padding-left:18px">{templates}</ul></div>
            <div><div style="font-size:12px;color:#64748b">Status</div><ul style="margin:6px 0;padding-left:18px">{status}</ul></div>
          </div>
        </div>"""

    return f"""<!DOCTYPE html>
<html><body style="font-family:Segoe UI,Arial,sans-serif;color:#0f172a;padding:20px">
  <h2 style="margin:0 0 4px">Envios WhatsApp #194 e #247</h2>
  <p style="margin:0 0 16px;color:#64748b">Período {escape(ini)} a {escape(fim)} · {len(relatorio['linhas'])} registros (CSV em anexo)</p>
  <div style="display:flex;flex-wrap:wrap">
    {bloco('#194 · Cliente (Qualidade)', relatorio['resumo_194'])}
    {bloco('#247 · Funil / Mailing', relatorio['resumo_247'])}
  </div>
  <p style="margin-top:20px;font-size:12px;color:#94a3b8">Fhub · relatório automático</p>
</body></html>"""


def enviar_relatorio(
    *,
    data_inicio: date | None = None,
    data_fim: date | None = None,
    destinatarios: list[str] | None = None,
    forcar: bool = False,
) -> dict[str, Any]:
    from crm_app.services.relatorio_historico_pap_service import emails_diretoria_admin

    relatorio = coletar_envios(data_inicio=data_inicio, data_fim=data_fim)
    ini = relatorio["data_inicio"]
    fim = relatorio["data_fim"]
    cache_key = f"{CACHE_KEY_PREFIX}:{ini.isoformat()}:{fim.isoformat()}"
    if not forcar and cache.get(cache_key):
        return {"ok": True, "pulado": True, "motivo": "já enviado para este período"}

    destinos = destinatarios or emails_diretoria_admin()
    if not destinos:
        return {"ok": False, "erro": "Nenhum e-mail de Diretoria/Admin cadastrado."}

    from_email = getattr(settings, "DEFAULT_FROM_EMAIL", None) or getattr(
        settings, "EMAIL_HOST_USER", None
    )
    if not from_email:
        return {"ok": False, "erro": "DEFAULT_FROM_EMAIL não configurado."}

    assunto = (
        f"[Fhub] Envios WA #194/#247 {ini.strftime('%d/%m')}–{fim.strftime('%d/%m/%Y')} "
        f"— 194:{relatorio['resumo_194']['total']} 247:{relatorio['resumo_247']['total']}"
    )
    try:
        msg = EmailMultiAlternatives(
            subject=assunto,
            body=montar_texto(relatorio),
            from_email=from_email,
            to=destinos,
        )
        msg.attach_alternative(montar_html(relatorio), "text/html")
        csv_bytes = montar_csv(relatorio)
        msg.attach(
            f"envios_whatsapp_194_247_{ini.isoformat()}_{fim.isoformat()}.csv",
            csv_bytes,
            "text/csv",
        )
        msg.send(fail_silently=False)
        cache.set(cache_key, True, 60 * 60 * 36)
        logger.info(
            "[RelatorioEnviosWA] Enviado para %s (194=%s 247=%s)",
            destinos,
            relatorio["resumo_194"]["total"],
            relatorio["resumo_247"]["total"],
        )
        return {
            "ok": True,
            "destinatarios": destinos,
            "resumo_194": relatorio["resumo_194"],
            "resumo_247": relatorio["resumo_247"],
            "linhas": len(relatorio["linhas"]),
            "periodo": f"{ini.isoformat()}..{fim.isoformat()}",
        }
    except Exception as exc:
        logger.exception("[RelatorioEnviosWA] Falha no envio: %s", exc)
        return {"ok": False, "erro": str(exc)}


def processar_envio_relatorio_envios_whatsapp() -> dict[str, Any]:
    """Scheduler: envia relatório do dia anterior."""
    ontem = timezone.localdate() - timedelta(days=1)
    return enviar_relatorio(data_inicio=ontem, data_fim=ontem, forcar=False)
