"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import { ACAO_ESTEIRA_INICIAL, type EstadoAcaoEsteira } from "./esteira-modelos";
import { COOKIE_ACESSO } from "./tokens";

const ERRO_COM = "Não foi possível falar com o servidor agora. Tente novamente.";
const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

function boolForm(formulario: FormData, nome: string) {
  const v = texto(formulario, nome).toLowerCase();
  return v === "true" || v === "1" || v === "on" || v === "sim";
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

function falha(resposta: RespostaDaApi<unknown>): EstadoAcaoEsteira {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "Assinatura inativa. Alterações bloqueadas." };
  }
  if (resposta.status === 403) return { erro: "Sem permissão nesta empresa." };
  const msg = mensagemDeErro(resposta.dados);
  return { erro: msg || ERRO_COM };
}

function slugOk(slug: string) {
  return SLUG_VALIDO.test(slug);
}

export async function patchVendaEsteira(
  _anterior: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  const id = Number(texto(formulario, "venda_id"));
  if (!slugOk(slug) || !Number.isInteger(id) || id < 1) return { erro: "Dados inválidos." };

  const corpo: Record<string, unknown> = {};
  const status = texto(formulario, "status_esteira");
  if (status) corpo.status_esteira = Number(status);
  const os = texto(formulario, "ordem_servico");
  if (os) corpo.ordem_servico = os;
  const dataAg = texto(formulario, "data_agendamento");
  if (dataAg) corpo.data_agendamento = dataAg;
  const periodo = texto(formulario, "periodo_agendamento");
  if (periodo) corpo.periodo_agendamento = periodo;
  const dataInst = texto(formulario, "data_instalacao");
  if (dataInst) corpo.data_instalacao = dataInst;
  const motivo = texto(formulario, "motivo_pendencia");
  if (motivo) corpo.motivo_pendencia = Number(motivo);
  const obs = texto(formulario, "observacoes");
  if (obs) corpo.observacoes = obs;
  const stAg = texto(formulario, "status_agendamento");
  if (stAg) corpo.status_agendamento = Number(stAg);
  if (formulario.has("enviar_whatsapp")) {
    corpo.enviar_whatsapp = boolForm(formulario, "enviar_whatsapp");
  }
  if (formulario.has("enviar_whatsapp_cliente")) {
    corpo.enviar_whatsapp_cliente = boolForm(formulario, "enviar_whatsapp_cliente");
  }
  if (formulario.has("antecipou_instalacao")) {
    corpo.antecipou_instalacao = boolForm(formulario, "antecipou_instalacao");
  }
  if (formulario.has("enviar_boas_vindas")) {
    corpo.enviar_boas_vindas = boolForm(formulario, "enviar_boas_vindas");
  }

  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/vendas/${id}/`, {
    metodo: "PATCH",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Venda atualizada.", id };
}

export async function iniciarConsultaStatusPap(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido." };
  const token = await tokenOuSair();
  const corpo: Record<string, unknown> = {
    aba: texto(formulario, "aba") || "TODOS",
    busca: texto(formulario, "busca"),
    periodo_agendamento: texto(formulario, "periodo_agendamento"),
    status_agendamento: texto(formulario, "status_agendamento"),
    tipo_pendencia: texto(formulario, "tipo_pendencia"),
    motivo_pendencia: texto(formulario, "motivo_pendencia"),
  };
  const resposta = await chamarApi("/api/crm/esteira/consulta-status-pap/iniciar/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Consulta PAP iniciada." };
}

export async function cancelarConsultaStatusPap(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido." };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/esteira/consulta-status-pap/cancelar/", {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Consulta PAP cancelada." };
}

export async function iniciarNioMassa(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido." };
  const token = await tokenOuSair();
  const corpo = {
    aba: texto(formulario, "aba") || "PENDEN",
    busca: texto(formulario, "busca"),
    periodo_agendamento: texto(formulario, "periodo_agendamento"),
    status_agendamento: texto(formulario, "status_agendamento"),
    tipo_pendencia: texto(formulario, "tipo_pendencia"),
    motivo_pendencia: texto(formulario, "motivo_pendencia"),
  };
  const resposta = await chamarApi("/api/crm/esteira/nio-reagendamento/iniciar/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Reagendamento Nio em massa iniciado." };
}

export async function cancelarNio(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido." };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/esteira/nio-reagendamento/cancelar/", {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Nio cancelado." };
}

export async function nioUnitario(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  const id = Number(texto(formulario, "venda_id"));
  if (!slugOk(slug) || !id) return { erro: "Dados inválidos." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/esteira/nio-reagendamento/${id}/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Nio unitário iniciado.", id };
}

export async function possoAntecipar(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  const id = Number(texto(formulario, "venda_id"));
  if (!slugOk(slug) || !id) return { erro: "Dados inválidos." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/esteira/posso-antecipar/${id}/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Pergunta enviada ao vendedor.", id };
}

export async function possoReagendar(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  const id = Number(texto(formulario, "venda_id"));
  if (!slugOk(slug) || !id) return { erro: "Dados inválidos." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/esteira/posso-reagendar/${id}/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Fluxo posso reagendar iniciado.", id };
}

export async function salvarConfigEsteira(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido." };
  const token = await tokenOuSair();
  const corpo: Record<string, unknown> = {
    whatsapp_backoffice: texto(formulario, "whatsapp_backoffice"),
  };
  if (formulario.has("relatorio_pendencia_cliente_ativo")) {
    corpo.relatorio_pendencia_cliente_ativo = boolForm(
      formulario,
      "relatorio_pendencia_cliente_ativo",
    );
  }
  const h1 = texto(formulario, "relatorio_pendencia_cliente_horario_1");
  if (h1) corpo.relatorio_pendencia_cliente_horario_1 = h1;
  const h2 = texto(formulario, "relatorio_pendencia_cliente_horario_2");
  if (h2) corpo.relatorio_pendencia_cliente_horario_2 = h2;
  const resposta = await chamarApi("/api/crm/esteira/config/", {
    metodo: "PATCH",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Configuração salva." };
}

export async function enviarLembreteInstalacao(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido." };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/esteira/enviar-lembrete-instalacao/", {
    metodo: "POST",
    corpo: {
      data: texto(formulario, "data"),
      periodo: texto(formulario, "periodo") || undefined,
    },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Lembrete enviado." };
}

export async function reagendarClienteLote(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido." };
  const token = await tokenOuSair();
  const params = new URLSearchParams();
  const aba = texto(formulario, "aba");
  if (aba) params.set("aba", aba);
  const confirmar = boolForm(formulario, "confirmar");
  params.set("confirmar", confirmar ? "true" : "false");
  const resposta = await chamarApi(`/api/crm/vendas/reagendar-cliente-lote/?${params}`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return {
    ok: true,
    detalhe: confirmar ? "Reagendamento com cliente disparado." : "Prévia OK — confirme o envio.",
  };
}

export { ACAO_ESTEIRA_INICIAL };
