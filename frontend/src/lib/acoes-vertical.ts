"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoVertical = { ok?: boolean; erro?: string; detalhe?: string; link?: string };

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(form: FormData, nome: string) {
  return String(form.get(nome) ?? "").trim();
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function criarCdoi(_a: EstadoVertical, form: FormData): Promise<EstadoVertical> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const token = await tokenOuSair();
  const corpo: Record<string, unknown> = {
    nome_condominio: texto(form, "nome_condominio"),
    nome_sindico: texto(form, "nome_sindico"),
    contato_sindico: texto(form, "contato_sindico"),
    cep: texto(form, "cep"),
    logradouro: texto(form, "logradouro"),
    numero: texto(form, "numero"),
    bairro: texto(form, "bairro"),
    cidade: texto(form, "cidade"),
    uf: texto(form, "uf"),
    infraestrutura_tipo: texto(form, "infraestrutura_tipo") || "FTTH",
    observacoes: texto(form, "observacoes"),
  };
  const resposta = await chamarApi("/api/crm/cdoi/novo/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
    tempoLimiteMs: 60_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao criar CDOI." };
  }
  refresh();
  return { ok: true, detalhe: "Solicitação criada." };
}

export async function iniciarVtop(_a: EstadoVertical, form: FormData): Promise<EstadoVertical> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !/^\d+$/.test(id)) return { erro: "Dados inválidos." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/cdoi/${id}/vtop/iniciar/`, {
    metodo: "POST",
    token,
    empresa: slug,
    tempoLimiteMs: 120_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao iniciar VTOP." };
  }
  refresh();
  return { ok: true, detalhe: "VTOP iniciado." };
}

export async function gerarLinkPrevenda(
  _a: EstadoVertical,
  form: FormData,
): Promise<EstadoVertical> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !/^\d+$/.test(id)) return { erro: "Dados inválidos." };
  const token = await tokenOuSair();
  const resposta = await chamarApi<Record<string, unknown>>(`/api/crm/prevenda/gerar-link/${id}/`, {
    metodo: "POST",
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao gerar link." };
  }
  const link = String(
    (resposta.dados as { link?: string; url?: string }).link ??
      (resposta.dados as { url?: string }).url ??
      "",
  );
  refresh();
  return { ok: true, link, detalhe: link || "Link gerado." };
}
