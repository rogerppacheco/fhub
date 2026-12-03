"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoPerformance = {
  ok?: boolean;
  erro?: string;
  detalhe?: string;
  regras?: Array<Record<string, unknown>>;
  historico?: Array<Record<string, unknown>>;
  grupos?: Array<Record<string, unknown>>;
};

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(form: FormData, nome: string) {
  return String(form.get(nome) ?? "").trim();
}

function boolForm(form: FormData, nome: string) {
  return texto(form, nome) === "1" || texto(form, nome) === "true" || texto(form, nome) === "on";
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function listarRegrasPerformance(
  _a: EstadoPerformance,
  form: FormData,
): Promise<EstadoPerformance> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const token = await tokenOuSair();
  const resposta = await chamarApi<Array<Record<string, unknown>>>("/api/crm/automacao-performance/", {
    metodo: "POST",
    corpo: { acao: "listar" },
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao listar regras." };
  }
  const regras = Array.isArray(resposta.dados) ? resposta.dados : [];
  return { ok: true, regras, detalhe: `${regras.length} regra(s)` };
}

export async function salvarRegraPerformance(
  _a: EstadoPerformance,
  form: FormData,
): Promise<EstadoPerformance> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const id = texto(form, "id");
  const dados: Record<string, unknown> = {
    nome: texto(form, "nome"),
    tipo: texto(form, "tipo") || "HORARIO",
    canal_alvo: texto(form, "canal_alvo") || "TODOS",
    cluster_alvo: texto(form, "cluster_alvo"),
    destinatarios: texto(form, "destinatarios"),
    ativo: boolForm(form, "ativo"),
    modo_envio: texto(form, "modo_envio") || "INTERVALO",
    intervalo_minutos: Number(texto(form, "intervalo_minutos") || "60"),
    hora_fim: Number(texto(form, "hora_fim") || "19"),
    tipo_relatorio: texto(form, "tipo_relatorio") || "HOJE",
    status_destinatarios: texto(form, "status_destinatarios") || "somente_ativos",
    prioridade: Number(texto(form, "prioridade") || "1"),
  };
  if (id) dados.id = Number(id);
  const horarios = texto(form, "horarios_especificos");
  if (horarios) {
    dados.horarios_especificos = horarios
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean);
  }
  const dias = texto(form, "dias_semana");
  if (dias) {
    dados.dias_semana = dias
      .split(",")
      .map((d) => Number(d.trim()))
      .filter((n) => Number.isFinite(n));
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/automacao-performance/", {
    metodo: "POST",
    corpo: { acao: "salvar", dados },
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao salvar regra." };
  }
  refresh();
  return { ok: true, detalhe: "Regra salva." };
}

export async function excluirRegraPerformance(
  _a: EstadoPerformance,
  form: FormData,
): Promise<EstadoPerformance> {
  const slug = texto(form, "slug");
  const id = Number(texto(form, "id"));
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(id) || id <= 0) {
    return { erro: "Regra inválida." };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/automacao-performance/", {
    metodo: "POST",
    corpo: { acao: "excluir", id },
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao excluir." };
  }
  refresh();
  return { ok: true, detalhe: "Regra excluída." };
}

export async function historicoEnvioPerformance(
  _a: EstadoPerformance,
  form: FormData,
): Promise<EstadoPerformance> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const token = await tokenOuSair();
  const resposta = await chamarApi<Array<Record<string, unknown>>>("/api/crm/automacao-performance/", {
    metodo: "POST",
    corpo: { acao: "historico" },
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao carregar histórico." };
  }
  const historico = Array.isArray(resposta.dados) ? resposta.dados : [];
  return { ok: true, historico, detalhe: `${historico.length} envio(s) hoje` };
}

export async function enviarWhatsappPerformance(
  _a: EstadoPerformance,
  form: FormData,
): Promise<EstadoPerformance> {
  const slug = texto(form, "slug");
  const chatId = texto(form, "chat_id");
  const tipo = texto(form, "tipo") || "HOJE";
  if (!SLUG_VALIDO.test(slug) || !chatId) {
    return { erro: "Informe o destino WhatsApp." };
  }
  const corpo: Record<string, unknown> = {
    chat_id: chatId,
    gerar_server: true,
    tipo,
    titulo: texto(form, "titulo") || `Performance ${tipo}`,
    canal: texto(form, "canal"),
    cluster: texto(form, "cluster"),
  };
  const mes = texto(form, "mes_referencia");
  const semana = texto(form, "semana_segunda");
  if (mes) corpo.mes_referencia = mes;
  if (semana) corpo.semana_segunda = semana;
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/performance-painel/enviar-whatsapp/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
    tempoLimiteMs: 120_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha no envio WhatsApp." };
  }
  const dados = resposta.dados as { enviados?: number; message?: string };
  return {
    ok: true,
    detalhe: dados.message || `Enviado para ${dados.enviados ?? 1} destino(s).`,
  };
}
