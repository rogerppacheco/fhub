"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoConhecimento = { ok?: boolean; erro?: string; detalhe?: string };

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(form: FormData, nome: string) {
  return String(form.get(nome) ?? "").trim();
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function uploadDocIa(
  _a: EstadoConhecimento,
  form: FormData,
): Promise<EstadoConhecimento> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { erro: "Selecione um arquivo." };
  const token = await tokenOuSair();
  const corpo = new FormData();
  corpo.append("arquivo", arquivo, arquivo.name);
  const titulo = texto(form, "titulo");
  if (titulo) corpo.append("titulo", titulo);
  const resposta = await chamarApi("/api/crm/conhecimento-ia/upload/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
    tempoLimiteMs: 180_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha no upload." };
  }
  refresh();
  return { ok: true };
}

export async function acaoDocIa(
  _a: EstadoConhecimento,
  form: FormData,
): Promise<EstadoConhecimento> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  const acao = texto(form, "acao");
  if (!SLUG_VALIDO.test(slug) || !/^\d+$/.test(id)) return { erro: "Dados inválidos." };
  const token = await tokenOuSair();
  const mapa: Record<string, { path: string; metodo: "POST" | "DELETE" }> = {
    toggle: { path: `/api/crm/conhecimento-ia/toggle-ativo/${id}/`, metodo: "POST" },
    reprocessar: { path: `/api/crm/conhecimento-ia/reprocessar/${id}/`, metodo: "POST" },
    delete: { path: `/api/crm/conhecimento-ia/delete/${id}/`, metodo: "DELETE" },
  };
  const conf = mapa[acao];
  if (!conf) return { erro: "Ação inválida." };
  const resposta = await chamarApi(conf.path, {
    metodo: conf.metodo,
    token,
    empresa: slug,
    tempoLimiteMs: 120_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha na ação." };
  }
  refresh();
  return { ok: true };
}

export async function adicionarUrlIa(
  _a: EstadoConhecimento,
  form: FormData,
): Promise<EstadoConhecimento> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/conhecimento-ia/urls/add/", {
    metodo: "POST",
    corpo: { url: texto(form, "url"), titulo: texto(form, "titulo") },
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao adicionar URL." };
  }
  refresh();
  return { ok: true };
}

export async function acaoUrlIa(
  _a: EstadoConhecimento,
  form: FormData,
): Promise<EstadoConhecimento> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  const acao = texto(form, "acao");
  if (!SLUG_VALIDO.test(slug) || !/^\d+$/.test(id)) return { erro: "Dados inválidos." };
  const token = await tokenOuSair();
  const mapa: Record<string, { path: string; metodo: "POST" | "DELETE" }> = {
    toggle: { path: `/api/crm/conhecimento-ia/urls/toggle-ativo/${id}/`, metodo: "POST" },
    reprocessar: { path: `/api/crm/conhecimento-ia/urls/reprocessar/${id}/`, metodo: "POST" },
    delete: { path: `/api/crm/conhecimento-ia/urls/delete/${id}/`, metodo: "DELETE" },
  };
  const conf = mapa[acao];
  if (!conf) return { erro: "Ação inválida." };
  const resposta = await chamarApi(conf.path, {
    metodo: conf.metodo,
    token,
    empresa: slug,
    tempoLimiteMs: 120_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha na ação." };
  }
  refresh();
  return { ok: true };
}
