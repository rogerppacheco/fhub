"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoApoia = { ok?: boolean; erro?: string; detalhe?: string };

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(form: FormData, nome: string) {
  return String(form.get(nome) ?? "").trim();
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function uploadApoia(_a: EstadoApoia, form: FormData): Promise<EstadoApoia> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) return { erro: "Selecione um arquivo." };
  const token = await tokenOuSair();
  const corpo = new FormData();
  corpo.append("arquivo", arquivo, arquivo.name);
  const titulo = texto(form, "titulo");
  const categoria = texto(form, "categoria");
  if (titulo) corpo.append("titulo", titulo);
  if (categoria) corpo.append("categoria", categoria);
  const resposta = await chamarApi("/api/crm/fhub-apoia/upload/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
    tempoLimiteMs: 120_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha no upload." };
  }
  refresh();
  return { ok: true, detalhe: "Arquivo enviado." };
}

export async function toggleApoia(_a: EstadoApoia, form: FormData): Promise<EstadoApoia> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !/^\d+$/.test(id)) return { erro: "Dados inválidos." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/fhub-apoia/toggle-active/${id}/`, {
    metodo: "PATCH",
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao alterar situação." };
  }
  refresh();
  return { ok: true, detalhe: "Situação do arquivo atualizada." };
}

export async function excluirApoia(_a: EstadoApoia, form: FormData): Promise<EstadoApoia> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !/^\d+$/.test(id)) return { erro: "Dados inválidos." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/fhub-apoia/delete/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao excluir." };
  }
  refresh();
  return { ok: true, detalhe: "Arquivo excluído com sucesso." };
}
