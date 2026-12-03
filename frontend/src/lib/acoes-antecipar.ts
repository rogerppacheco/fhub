"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoAntecipar = {
  ok?: boolean;
  erro?: string;
  detalhe?: string;
  resultados?: Array<Record<string, unknown>>;
};

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(form: FormData, nome: string) {
  return String(form.get(nome) ?? "").trim();
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function buscarAntecipar(
  _a: EstadoAntecipar,
  form: FormData,
): Promise<EstadoAntecipar> {
  const slug = texto(form, "slug");
  const q = texto(form, "q");
  if (!SLUG_VALIDO.test(slug) || !q) {
    return { erro: "Informe OS, CPF ou contrato para buscar." };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>(
    `/api/crm/antecipar-instalacao/buscar/?q=${encodeURIComponent(q)}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Busca indisponível." };
  }
  const itens = Array.isArray(resposta.dados)
    ? (resposta.dados as Array<Record<string, unknown>>)
    : (((resposta.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);
  return { ok: true, resultados: itens, detalhe: `${itens.length} resultado(s)` };
}

export async function solicitarAntecipar(
  _a: EstadoAntecipar,
  form: FormData,
): Promise<EstadoAntecipar> {
  const slug = texto(form, "slug");
  const vendaId = Number(texto(form, "venda_id"));
  const tipo = texto(form, "tipo") || "antecipacao";
  const observacao = texto(form, "observacao");
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: "Venda inválida." };
  }
  const corpo: Record<string, unknown> = {
    venda_id: vendaId,
    tipo,
    observacao,
  };
  if (tipo === "reparo") {
    corpo.data_opcao_1 = texto(form, "data_opcao_1");
    corpo.turno_opcao_1 = texto(form, "turno_opcao_1");
    corpo.data_opcao_2 = texto(form, "data_opcao_2");
    corpo.turno_opcao_2 = texto(form, "turno_opcao_2");
    corpo.observacao_reparo = observacao;
  }
  if (tipo === "instalacao_fisica") {
    corpo.descricao_solicitacao = observacao || texto(form, "descricao_solicitacao");
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/antecipar-instalacao/solicitar/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
    tempoLimiteMs: 120_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Não foi possível solicitar." };
  }
  refresh();
  return { ok: true, detalhe: "Solicitação enviada." };
}

export async function salvarConfigAntecipar(
  _a: EstadoAntecipar,
  form: FormData,
): Promise<EstadoAntecipar> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const horariosRaw = texto(form, "relatorio_esteira_horarios");
  const horarios = horariosRaw
    ? horariosRaw
        .split(",")
        .map((h) => h.trim())
        .filter(Boolean)
    : [];
  const grupoIds = texto(form, "grupo_ids")
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);
  const telefones = texto(form, "telefones_destino")
    .split(/[,;\n]/)
    .map((t) => t.trim())
    .filter(Boolean);
  const corpo: Record<string, unknown> = {
    nome_gc: texto(form, "nome_gc"),
    telefone_gc: texto(form, "telefone_gc"),
    email_gc: texto(form, "email_gc"),
    relatorio_esteira_gc_ativo: texto(form, "relatorio_esteira_gc_ativo") === "1",
    sem_slot_email_gc_ativo: texto(form, "sem_slot_email_gc_ativo") === "1",
    teams_notificacao_ativo: texto(form, "teams_notificacao_ativo") === "1",
    telefones_destino: telefones,
  };
  if (grupoIds.length) corpo.grupo_ids = grupoIds;
  else if (texto(form, "grupo_ids") === "") corpo.grupo_ids = [];
  if (horarios.length) corpo.relatorio_esteira_horarios = horarios;
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/antecipar-instalacao/config/", {
    metodo: "PATCH",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao salvar config." };
  }
  refresh();
  return { ok: true, detalhe: "Configuração salva." };
}

export async function registrarRespostaGc(
  _a: EstadoAntecipar,
  form: FormData,
): Promise<EstadoAntecipar> {
  const slug = texto(form, "slug");
  const id = Number(texto(form, "id"));
  const respostaGc = texto(form, "resposta_gc");
  const complemento = texto(form, "complemento_mensagem_vendedor");
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(id) || id <= 0 || !respostaGc) {
    return { erro: "Dados inválidos para resposta GC." };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/antecipar-instalacao/solicitacao/${id}/resposta/`, {
    metodo: "PATCH",
    corpo: {
      resposta_gc: respostaGc,
      complemento_mensagem_vendedor: complemento,
    },
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao registrar resposta." };
  }
  const dados = resposta.dados as { message?: string };
  refresh();
  return { ok: true, detalhe: dados.message || "Resposta registrada." };
}
