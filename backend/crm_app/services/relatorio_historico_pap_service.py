"""
Relatório matinal do Histórico PAP (Interesse/Venda) para Diretoria e Admin.

Resume buscas do dia (ou da última janela): status, login usado, período,
encontrados/novos/ignorados, erros e pausa de rotina.
"""
from __future__ import annotations

import logging
from datetime import date, datetime, timedelta
from typing import Any

from django.conf import settings
from django.core.cache import cache
from django.core.mail import EmailMultiAlternatives
from django.db.models import Q
from django.utils import timezone
from django.utils.html import escape

logger = logging.getLogger(__name__)

CACHE_KEY_PREFIX = "relatorio_hist_pap_email"
HORARIO_PADRAO = "07:15"


def emails_diretoria_admin() -> list[str]:
    """Destinatários ativos de Diretoria/Admin (e-mails reais)."""
    from usuarios.models import Usuario

    qs = (
        Usuario.objects.filter(is_active=True)
        .filter(
            Q(perfil__nome__iexact="Diretoria")
            | Q(perfil__cod_perfil__iexact="diretoria")
            | Q(groups__name__iexact="Diretoria")
            | Q(perfil__nome__iexact="Admin")
            | Q(perfil__cod_perfil__iexact="admin")
            | Q(groups__name__iexact="Admin")
            | Q(is_superuser=True)
        )
        .exclude(Q(email__isnull=True) | Q(email__exact=""))
        .distinct()
        .values_list("email", flat=True)
    )
    out: list[str] = []
    vistos: set[str] = set()
    for raw in qs:
        email = (raw or "").strip().lower()
        if not email or "@" not in email:
            continue
        if email.endswith("@local.com") or email.endswith(".local"):
            continue
        if email in vistos:
            continue
        vistos.add(email)
        out.append(email)
    return out


def _fmt_dt(valor: datetime | None) -> str:
    if not valor:
        return "—"
    local = timezone.localtime(valor) if timezone.is_aware(valor) else valor
    return local.strftime("%d/%m/%Y %H:%M")


def _fmt_date(valor: date | None) -> str:
    return valor.strftime("%d/%m/%Y") if valor else "—"


def coletar_buscas_dia(data_ref: date | None = None) -> dict[str, Any]:
    """Buscas iniciadas no dia local (automáticas e manuais)."""
    from crm_app.models import HistoricoPapBusca
    from crm_app.historico_pap_service import obter_pausa_rotina_automatica

    dia = data_ref or timezone.localdate()
    inicio = timezone.make_aware(datetime.combine(dia, datetime.min.time()))
    fim = inicio + timedelta(days=1)

    rows = (
        HistoricoPapBusca.objects.filter(iniciado_em__gte=inicio, iniciado_em__lt=fim)
        .select_related("login_pap", "usuario")
        .order_by("iniciado_em")
    )
    pausa = obter_pausa_rotina_automatica()
    itens: list[dict[str, Any]] = []
    for b in rows:
        rj = b.relatorio_json or {}
        itens.append(
            {
                "id": b.id,
                "status": b.status,
                "tipos": list(b.tipos or []),
                "data_inicio": b.data_inicio,
                "data_fim": b.data_fim,
                "encontrados": int(b.encontrados or 0),
                "novos": int(b.novos or 0),
                "ignorados": int(b.ignorados or 0),
                "por_tipo": dict(b.por_tipo or {}),
                "mensagem": (b.mensagem or "").strip(),
                "login_pap": getattr(b.login_pap, "username", None) or "—",
                "usuario": getattr(b.usuario, "username", None) or ("rotina" if rj.get("origem_automatica") else "—"),
                "origem_automatica": bool(rj.get("origem_automatica")),
                "iniciado_em": b.iniciado_em,
                "finalizado_em": b.finalizado_em,
                "relatorio": rj,
            }
        )
    return {
        "data_ref": dia,
        "itens": itens,
        "pausa_rotina": pausa,
        "totais": {
            "buscas": len(itens),
            "concluidas": sum(1 for i in itens if i["status"] == "concluido"),
            "erros": sum(1 for i in itens if i["status"] == "erro"),
            "em_andamento": sum(1 for i in itens if i["status"] in ("pendente", "em_andamento")),
            "encontrados": sum(i["encontrados"] for i in itens),
            "novos": sum(i["novos"] for i in itens),
            "ignorados": sum(i["ignorados"] for i in itens),
        },
    }


def montar_texto(relatorio: dict[str, Any]) -> str:
    dia = relatorio["data_ref"]
    t = relatorio["totais"]
    linhas = [
        f"Relatório Histórico PAP — {dia.strftime('%d/%m/%Y')}",
        "",
        f"Buscas: {t['buscas']} | Concluídas: {t['concluidas']} | Erros: {t['erros']} | Em andamento: {t['em_andamento']}",
        f"Lidos na API: {t['encontrados']} | Novos gravados: {t['novos']} | Já existiam: {t['ignorados']}",
        "",
    ]
    pausa = relatorio.get("pausa_rotina")
    if pausa:
        linhas.append(
            f"⚠ ROTINA PAUSADA — login {pausa.get('login_pap') or '—'} | {pausa.get('motivo') or '—'}"
        )
        linhas.append("")
    if not relatorio["itens"]:
        linhas.append("Nenhuma busca registrada neste dia.")
        return "\n".join(linhas)

    for i in relatorio["itens"]:
        tipos = ", ".join(i["tipos"]) or "—"
        linhas.extend(
            [
                f"#{i['id']} [{i['status'].upper()}] {tipos}",
                f"  Período: {_fmt_date(i['data_inicio'])} → {_fmt_date(i['data_fim'])}",
                f"  Login PAP: {i['login_pap']} | Solicitante: {i['usuario']}"
                f" | Auto: {'sim' if i['origem_automatica'] else 'não'}",
                f"  Lidos: {i['encontrados']} | Novos: {i['novos']} | Ignorados: {i['ignorados']}",
                f"  Por tipo: {i['por_tipo'] or '{}'}",
                f"  Início: {_fmt_dt(i['iniciado_em'])} | Fim: {_fmt_dt(i['finalizado_em'])}",
            ]
        )
        if i["mensagem"]:
            linhas.append(f"  Mensagem: {i['mensagem']}")
        linhas.append("")
    return "\n".join(linhas)


def montar_html(relatorio: dict[str, Any]) -> str:
    dia = relatorio["data_ref"]
    t = relatorio["totais"]
    cor_ok = "#166534"
    cor_erro = "#b91c1c"
    cor_warn = "#a16207"

    def badge(status: str) -> str:
        s = (status or "").lower()
        if s == "concluido":
            cor = cor_ok
        elif s == "erro":
            cor = cor_erro
        else:
            cor = cor_warn
        return (
            f'<span style="display:inline-block;padding:2px 8px;border-radius:999px;'
            f'background:{cor};color:#fff;font-size:12px;font-weight:600">{escape(s)}</span>'
        )

    cards = "".join(
        [
            f'<td style="padding:10px 14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;text-align:center">'
            f'<div style="font-size:11px;color:#64748b;text-transform:uppercase">{escape(rotulo)}</div>'
            f'<div style="font-size:22px;font-weight:700;color:#0f172a">{valor}</div></td>'
            for rotulo, valor in (
                ("Buscas", t["buscas"]),
                ("Concluídas", t["concluidas"]),
                ("Erros", t["erros"]),
                ("Novos", t["novos"]),
            )
        ]
    )

    pausa_html = ""
    pausa = relatorio.get("pausa_rotina")
    if pausa:
        pausa_html = (
            '<div style="margin:16px 0;padding:12px 14px;background:#fef2f2;border:1px solid #fecaca;'
            f'border-radius:8px;color:{cor_erro}">'
            f"<strong>Rotina automática pausada</strong><br>"
            f"Login: {escape(str(pausa.get('login_pap') or '—'))}<br>"
            f"{escape(str(pausa.get('motivo') or '—'))}"
            "</div>"
        )

    blocos = []
    if not relatorio["itens"]:
        blocos.append('<p style="color:#64748b">Nenhuma busca registrada neste dia.</p>')
    for i in relatorio["itens"]:
        tipos = ", ".join(i["tipos"]) or "—"
        msg = f'<p style="margin:8px 0 0;color:#334155"><em>{escape(i["mensagem"])}</em></p>' if i["mensagem"] else ""
        blocos.append(
            f'<div style="margin:14px 0;padding:14px;border:1px solid #e2e8f0;border-radius:10px">'
            f'<div style="display:flex;gap:10px;align-items:center;margin-bottom:8px">'
            f'<strong>#{i["id"]}</strong> {badge(i["status"])}'
            f'<span style="color:#64748b">{escape(tipos)}</span></div>'
            f'<table style="width:100%;font-size:13px;color:#334155">'
            f'<tr><td>Período</td><td>{escape(_fmt_date(i["data_inicio"]))} → {escape(_fmt_date(i["data_fim"]))}</td></tr>'
            f'<tr><td>Login PAP</td><td>{escape(i["login_pap"])}</td></tr>'
            f'<tr><td>Solicitante</td><td>{escape(str(i["usuario"]))} '
            f'({"auto" if i["origem_automatica"] else "manual"})</td></tr>'
            f'<tr><td>Lidos / novos / ignorados</td><td>{i["encontrados"]} / {i["novos"]} / {i["ignorados"]}</td></tr>'
            f'<tr><td>Por tipo</td><td>{escape(str(i["por_tipo"] or {}))}</td></tr>'
            f'<tr><td>Início / fim</td><td>{escape(_fmt_dt(i["iniciado_em"]))} / {escape(_fmt_dt(i["finalizado_em"]))}</td></tr>'
            f"</table>{msg}</div>"
        )

    return f"""<!DOCTYPE html>
<html><body style="font-family:Segoe UI,Arial,sans-serif;background:#fff;color:#0f172a;padding:20px">
  <h2 style="margin:0 0 6px">Histórico PAP — {_fmt_date(dia)}</h2>
  <p style="margin:0 0 16px;color:#64748b">Resumo das buscas Interesse/Venda no Fhub.</p>
  <table style="border-collapse:separate;border-spacing:8px;width:100%"><tr>{cards}</tr></table>
  {pausa_html}
  {''.join(blocos)}
  <p style="margin-top:24px;font-size:12px;color:#94a3b8">Fhub · relatório automático</p>
</body></html>"""


def enviar_relatorio(
    *,
    data_ref: date | None = None,
    destinatarios: list[str] | None = None,
    forcar: bool = False,
) -> dict[str, Any]:
    """Monta e envia o e-mail. Usa cache diário para não duplicar (salvo forcar=True)."""
    from tenants.utils import get_current_tenant

    relatorio = coletar_buscas_dia(data_ref)
    dia = relatorio["data_ref"]
    tenant = get_current_tenant()
    slug = getattr(tenant, "slug", None) or "global"
    cache_key = f"{CACHE_KEY_PREFIX}:{slug}:{dia.isoformat()}"
    if not forcar and cache.get(cache_key):
        return {"ok": True, "pulado": True, "motivo": "já enviado hoje", "data_ref": dia.isoformat()}

    destinos = destinatarios or emails_diretoria_admin()
    if not destinos:
        return {"ok": False, "erro": "Nenhum e-mail de Diretoria/Admin cadastrado.", "data_ref": dia.isoformat()}

    from_email = getattr(settings, "DEFAULT_FROM_EMAIL", None) or getattr(
        settings, "EMAIL_HOST_USER", None
    )
    if not from_email:
        return {"ok": False, "erro": "DEFAULT_FROM_EMAIL não configurado.", "data_ref": dia.isoformat()}

    assunto = f"[Fhub] Histórico PAP {dia.strftime('%d/%m/%Y')} — novos {relatorio['totais']['novos']} | erros {relatorio['totais']['erros']}"
    texto = montar_texto(relatorio)
    html = montar_html(relatorio)
    try:
        msg = EmailMultiAlternatives(
            subject=assunto,
            body=texto,
            from_email=from_email,
            to=destinos,
        )
        msg.attach_alternative(html, "text/html")
        msg.send(fail_silently=False)
        cache.set(cache_key, True, 60 * 60 * 36)
        logger.info(
            "[RelatorioHistPAP] Enviado para %s (buscas=%s novos=%s erros=%s)",
            destinos,
            relatorio["totais"]["buscas"],
            relatorio["totais"]["novos"],
            relatorio["totais"]["erros"],
        )
        return {
            "ok": True,
            "destinatarios": destinos,
            "data_ref": dia.isoformat(),
            "totais": relatorio["totais"],
        }
    except Exception as exc:
        logger.exception("[RelatorioHistPAP] Falha no envio: %s", exc)
        return {"ok": False, "erro": str(exc), "data_ref": dia.isoformat()}


def processar_envio_relatorio_historico_pap() -> dict[str, Any]:
    """Entrada do scheduler (uma vez ao dia).

    Sem tenant no contexto, percorre cada empresa ativa com ``tenant_context``.
    """
    from tenants.utils import empresas_ativas_para_job, get_current_tenant, tenant_context

    if get_current_tenant() is not None:
        return enviar_relatorio(forcar=False)

    resultados = []
    for empresa in empresas_ativas_para_job():
        with tenant_context(empresa):
            resultados.append({"empresa": empresa.slug, **enviar_relatorio(forcar=False)})
    return {
        "ok": True,
        "empresas": len(resultados),
        "resultados": resultados,
    }
