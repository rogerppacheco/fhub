"""Gera Word com lista de templates Meta e status de aprovação.

Status:
- APROVADO: houve envio com sucesso no CRM (prova de aceite pela Meta), ou marcado na doc.
- SEM EVIDÊNCIA: está no catálogo local, mas sem envio OK registrado.
- A SUBMETER / REAPROVAR: conforme docs de solicitação.

Uso:
  python docs/gerar_docx_status_templates.py
"""
from __future__ import annotations

import os
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "gestao_equipes.settings")

import django

django.setup()

from django.db.models import Count
from django.utils import timezone
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

from crm_app.models import FunilTemplateEnvio, MailingEnvio
from crm_app.services.mailing_templates import TEMPLATE_SPECS
from crm_app.services.whatsapp.nio_templates import (
    TEMPLATE_BOTOES,
    TEMPLATE_BODY_PREVIEW,
)

DOCS = Path(__file__).resolve().parent
OUT = DOCS / "WhatsApp_Templates_Status_Aprovacao.docx"

# Catálogo operacional (módulo / uso esperado)
CATALOGO = [
    # Funil
    {"nome": "nio_consulta_viabilidade_v1", "modulo": "Funil · Interesse", "categoria": "UTILITY", "conexao": "#247 Funil"},
    {"nome": "nio_reativacao_contrato_v1", "modulo": "Funil · Churn", "categoria": "UTILITY", "conexao": "#247 Funil"},
    {"nome": "nio_selfie_pendente_v1", "modulo": "Funil · Bio", "categoria": "UTILITY", "conexao": "#247 Funil"},
    {"nome": "nio_boas_vindas_indicacao_v1", "modulo": "Funil · Pós-instalação", "categoria": "MARKETING", "conexao": "#247 Funil"},
    # Qualidade / cliente (#194)
    {"nome": "nio_boas_vindas_v1", "modulo": "Qualidade · Boas-vindas", "categoria": "UTILITY", "conexao": "#194 Cliente"},
    {"nome": "nio_confirmacao_pedido_v1", "modulo": "Qualidade · Confirmação", "categoria": "UTILITY", "conexao": "#194 Cliente"},
    {"nome": "nio_lembrete_instalacao_v1", "modulo": "Qualidade · Lembrete instalação", "categoria": "UTILITY", "conexao": "#194 Cliente"},
    {"nome": "nio_instalacao_confirmada_v1_2", "modulo": "Qualidade · Instalação confirmada", "categoria": "UTILITY", "conexao": "#194 Cliente"},
    {"nome": "nio_fatura_lembrete_5d_antes_v1", "modulo": "Qualidade · Fatura lembrete", "categoria": "UTILITY", "conexao": "#194 Cliente"},
    {"nome": "nio_fatura_vencida_5d_v1", "modulo": "Qualidade · Fatura vencida", "categoria": "UTILITY", "conexao": "#194 Cliente"},
    {"nome": "nio_fatura_cobranca_recorrente_v1", "modulo": "Qualidade · Fatura recorrente", "categoria": "UTILITY", "conexao": "#194 Cliente"},
    {"nome": "nio_fatura_reducao_sinal_v1", "modulo": "Qualidade · Redução sinal", "categoria": "UTILITY", "conexao": "#194 Cliente"},
    {"nome": "nio_pendencia_reagendamento_v1", "modulo": "Qualidade · Pendência reagendamento", "categoria": "UTILITY", "conexao": "#194 Cliente"},
    {"nome": "nio_reagendamento_cliente_v1", "modulo": "Qualidade · Reagendamento cliente", "categoria": "UTILITY", "conexao": "#194 Cliente"},
    # Mailing
    {"nome": "mailing_reparo_v1", "modulo": "Mailing · Reparo", "categoria": "UTILITY", "conexao": "#247 Funil"},
    {"nome": "mailing_instalacao_v1", "modulo": "Mailing · Instalação", "categoria": "UTILITY", "conexao": "#247 Funil"},
    {"nome": "mailing_mudanca_v1", "modulo": "Mailing · Mudança", "categoria": "UTILITY", "conexao": "#247 Funil"},
    {"nome": "mailing_servico_v1", "modulo": "Mailing · Serviço", "categoria": "UTILITY", "conexao": "#247 Funil"},
    {"nome": "mailing_cancelamento_v1", "modulo": "Mailing · Cancelamento", "categoria": "UTILITY", "conexao": "#247 Funil"},
    {"nome": "mailing_fechado_v1", "modulo": "Mailing · Fechado", "categoria": "UTILITY", "conexao": "#247 Funil"},
    {"nome": "mailing_aberto_v1", "modulo": "Mailing · Aberto/Técnico", "categoria": "UTILITY", "conexao": "#247 Funil"},
    {"nome": "mailing_generico_v1", "modulo": "Mailing · Genérico", "categoria": "UTILITY", "conexao": "#247 Funil"},
]

# Observações manuais (doc de solicitação)
OBS_MANUAL = {
    "nio_consulta_viabilidade_v1": "Doc: conferir se permanece APPROVED na WABA #247.",
    "nio_reativacao_contrato_v1": "Doc: conferir se permanece APPROVED na WABA #247.",
    "nio_selfie_pendente_v1": "Doc: editar/reaprovar (2 variáveis nome + Prot.). Em produção já houve envios OK.",
    "nio_boas_vindas_indicacao_v1": "Doc: MARKETING opcional — criar se ainda não existir na #247.",
    "mailing_reparo_v1": "Doc: submeter/criar na #247 se ainda não estiver APPROVED.",
    "mailing_instalacao_v1": "Doc: submeter/criar na #247 se ainda não estiver APPROVED.",
    "mailing_mudanca_v1": "Doc: submeter/criar na #247 se ainda não estiver APPROVED.",
    "mailing_servico_v1": "Doc: submeter/criar na #247 se ainda não estiver APPROVED.",
    "mailing_cancelamento_v1": "Doc: submeter/criar na #247 se ainda não estiver APPROVED.",
    "mailing_fechado_v1": "Doc: submeter/criar na #247 — sem envio OK no CRM ainda.",
    "mailing_aberto_v1": "Doc: submeter/criar na #247 — sem envio OK no CRM ainda.",
    "mailing_generico_v1": "Doc: submeter/criar na #247 — sem envio OK no CRM ainda.",
}


def _set_run_font(run, size=11, bold=False, color=None):
    run.font.size = Pt(size)
    run.font.bold = bold
    run.font.name = "Calibri"
    r = run._element
    rPr = r.get_or_add_rPr()
    rFonts = rPr.get_or_add_rFonts()
    rFonts.set(qn("w:eastAsia"), "Calibri")
    if color is not None:
        run.font.color.rgb = color


def add_heading(doc, text, level=1):
    p = doc.add_heading(text, level=level)
    for run in p.runs:
        _set_run_font(run, size=16 if level == 1 else 13, bold=True)
    return p


def add_p(doc, text, *, bold=False, size=11, color=None, after=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(after)
    run = p.add_run(text)
    _set_run_font(run, size=size, bold=bold, color=color)
    return p


def _shade_cell(cell, hex_color: str):
    from docx.oxml import OxmlElement

    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), hex_color)
    shd.set(qn("w:val"), "clear")
    tc_pr.append(shd)


def add_table(doc, headers, rows):
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = "Table Grid"
    table.autofit = True
    hdr = table.rows[0].cells
    for i, h in enumerate(headers):
        hdr[i].text = ""
        p = hdr[i].paragraphs[0]
        run = p.add_run(h)
        _set_run_font(run, size=10, bold=True, color=RGBColor(255, 255, 255))
        _shade_cell(hdr[i], "1F4E79")
    for r_i, row in enumerate(rows):
        cells = table.rows[r_i + 1].cells
        for c_i, val in enumerate(row):
            cells[c_i].text = ""
            p = cells[c_i].paragraphs[0]
            run = p.add_run(str(val))
            _set_run_font(run, size=9)
    doc.add_paragraph()
    return table


def estatisticas_envio() -> dict[str, dict]:
    out: dict[str, dict] = {}
    for model, campo in (
        (FunilTemplateEnvio, "template_nome"),
        (MailingEnvio, "template_nome"),
    ):
        qs = (
            model.objects.values(campo, "sucesso")
            .annotate(n=Count("id"))
            .order_by(campo)
        )
        for row in qs:
            nome = (row.get(campo) or "").strip()
            if not nome:
                continue
            slot = out.setdefault(nome, {"ok": 0, "falha": 0})
            if row.get("sucesso"):
                slot["ok"] += int(row["n"] or 0)
            else:
                slot["falha"] += int(row["n"] or 0)
    return out


def botoes_de(nome: str) -> str:
    btns = TEMPLATE_BOTOES.get(nome) or []
    if not btns:
        for spec in TEMPLATE_SPECS:
            if spec.get("nome") == nome:
                btns = spec.get("botoes") or []
                break
    return " | ".join(btns) if btns else "—"


def classificar(nome: str, stats: dict) -> tuple[str, str]:
    st = stats.get(nome) or {"ok": 0, "falha": 0}
    if st["ok"] > 0:
        return (
            "APROVADO",
            f"Envio OK no CRM: {st['ok']} sucesso(s), {st['falha']} falha(s). {OBS_MANUAL.get(nome, '')}".strip(),
        )
    if nome in OBS_MANUAL and "submeter" in OBS_MANUAL[nome].lower():
        return "A SUBMETER", OBS_MANUAL[nome]
    if nome in OBS_MANUAL and "reaprovar" in OBS_MANUAL[nome].lower():
        return "REAPROVAR", OBS_MANUAL[nome]
    if nome in OBS_MANUAL:
        return "CONFERIR NA WABA", OBS_MANUAL[nome]
    if nome in TEMPLATE_BODY_PREVIEW or nome in TEMPLATE_BOTOES or any(
        s.get("nome") == nome for s in TEMPLATE_SPECS
    ):
        return "SEM EVIDÊNCIA", "No catálogo local; sem envio com sucesso registrado no CRM."
    return "DESCONHECIDO", "Fora do catálogo operacional."


def main():
    stats = estatisticas_envio()
    nomes = {c["nome"] for c in CATALOGO}
    # Inclui qualquer template que já tenha sido enviado, mesmo fora do catálogo fixo
    for nome in stats:
        if nome not in nomes:
            CATALOGO.append(
                {
                    "nome": nome,
                    "modulo": "Outro (visto em envios)",
                    "categoria": "—",
                    "conexao": "—",
                }
            )
            nomes.add(nome)

    linhas = []
    for item in CATALOGO:
        nome = item["nome"]
        status, evid = classificar(nome, stats)
        st = stats.get(nome) or {"ok": 0, "falha": 0}
        linhas.append(
            {
                **item,
                "status": status,
                "evidencia": evid,
                "ok": st["ok"],
                "falha": st["falha"],
                "botoes": botoes_de(nome),
            }
        )

    ordem_status = {
        "APROVADO": 0,
        "CONFERIR NA WABA": 1,
        "REAPROVAR": 2,
        "A SUBMETER": 3,
        "SEM EVIDÊNCIA": 4,
        "DESCONHECIDO": 5,
    }
    linhas.sort(key=lambda x: (ordem_status.get(x["status"], 9), x["modulo"], x["nome"]))

    aprovados = [x for x in linhas if x["status"] == "APROVADO"]
    nao = [x for x in linhas if x["status"] != "APROVADO"]

    doc = Document()
    for section in doc.sections:
        section.top_margin = Cm(1.8)
        section.bottom_margin = Cm(1.8)
        section.left_margin = Cm(1.8)
        section.right_margin = Cm(1.8)

    titulo = doc.add_paragraph()
    titulo.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = titulo.add_run("Templates WhatsApp Meta — Status de Aprovação")
    _set_run_font(run, size=18, bold=True, color=RGBColor(31, 78, 121))

    agora = timezone.localtime()
    add_p(
        doc,
        f"Gerado em {agora.strftime('%d/%m/%Y %H:%M')} (America/Sao_Paulo). "
        "A API WhatsAtende /templates não retornou status; a classificação usa "
        "evidência de envio no CRM (sucesso = template aceito pela Meta) + notas do "
        "documento de solicitação.",
        size=10,
        color=RGBColor(80, 80, 80),
    )

    add_heading(doc, "1. Resumo", level=1)
    add_p(doc, f"Total de templates listados: {len(linhas)}")
    add_p(doc, f"Com aprovação comprovada (envio OK): {len(aprovados)}", bold=True, color=RGBColor(25, 135, 84))
    add_p(doc, f"Sem aprovação comprovada / a tratar: {len(nao)}", bold=True, color=RGBColor(220, 53, 69))

    add_heading(doc, "2. Aprovados (evidência de envio OK no CRM)", level=1)
    if not aprovados:
        add_p(doc, "Nenhum template com envio bem-sucedido encontrado.")
    else:
        add_table(
            doc,
            ["Template", "Módulo", "Conexão", "OK", "Falhas", "Botões"],
            [
                [a["nome"], a["modulo"], a["conexao"], a["ok"], a["falha"], a["botoes"]]
                for a in aprovados
            ],
        )
        for a in aprovados:
            add_p(doc, f"• {a['nome']}: {a['evidencia']}", size=9, after=2)

    add_heading(doc, "3. Sem aprovação comprovada / a tratar", level=1)
    if not nao:
        add_p(doc, "Nenhum pendente.")
    else:
        add_table(
            doc,
            ["Template", "Status", "Módulo", "Conexão", "OK", "Falhas", "Observação"],
            [
                [
                    n["nome"],
                    n["status"],
                    n["modulo"],
                    n["conexao"],
                    n["ok"],
                    n["falha"],
                    n["evidencia"][:120],
                ]
                for n in nao
            ],
        )

    add_heading(doc, "4. Lista completa", level=1)
    add_table(
        doc,
        ["Template", "Status", "Categoria", "Módulo", "Conexão", "Botões"],
        [
            [x["nome"], x["status"], x["categoria"], x["modulo"], x["conexao"], x["botoes"]]
            for x in linhas
        ],
    )

    add_heading(doc, "5. Legenda", level=1)
    for k, v in [
        ("APROVADO", "Houve pelo menos 1 envio com sucesso no CRM → Meta aceitou o template."),
        ("CONFERIR NA WABA", "Doc pede conferência na conta WhatsAtende/Meta."),
        ("REAPROVAR", "Doc pede edição e nova aprovação."),
        ("A SUBMETER", "Previsto no pacote, mas ainda sem evidência de APPROVED."),
        ("SEM EVIDÊNCIA", "Existe no catálogo do sistema, sem envio OK registrado."),
    ]:
        add_p(doc, f"{k}: {v}", size=10, after=2)

    add_p(
        doc,
        "Fonte complementar: docs/SOLICITACAO_APROVACAO_TEMPLATES_FUNIL.md · "
        f"arquivo gerado: {OUT.name}",
        size=9,
        color=RGBColor(100, 100, 100),
    )

    doc.save(OUT)
    print(f"OK -> {OUT}")
    print(f"Aprovados: {len(aprovados)} | Pendentes/outros: {len(nao)} | Total: {len(linhas)}")
    return str(OUT)


if __name__ == "__main__":
    main()
