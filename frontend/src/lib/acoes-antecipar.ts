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
  const observacao = texto(form, "observacao");
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: "Venda inválida." };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/antecipar-instalacao/solicitar/", {
    metodo: "POST",
    corpo: { venda_id: vendaId, observacao },
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Não foi possível solicitar." };
  }
  refresh();
  return { ok: true, detalhe: "Solicitação enviada." };
}
