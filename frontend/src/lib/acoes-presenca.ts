"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoPresenca = { ok?: boolean; erro?: string; detalhe?: string };

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(form: FormData, nome: string) {
  return String(form.get(nome) ?? "").trim();
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function salvarRegistroPresenca(
  _a: EstadoPresenca,
  form: FormData,
): Promise<EstadoPresenca> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const token = await tokenOuSair();
  const id = texto(form, "id");
  const corpo: Record<string, unknown> = {
    colaborador: Number(texto(form, "colaborador")) || undefined,
    data: texto(form, "data"),
    status: texto(form, "status") === "1" || texto(form, "status") === "true",
    motivo: texto(form, "motivo") ? Number(texto(form, "motivo")) : null,
    observacao: texto(form, "observacao"),
  };
  const caminho = id ? `/api/presenca/registros/${id}/` : "/api/presenca/registros/";
  const resposta = await chamarApi(caminho, {
    metodo: id ? "PATCH" : "POST",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao salvar presença." };
  }
  refresh();
  return { ok: true };
}

export async function confirmarDiaPresenca(
  _a: EstadoPresenca,
  form: FormData,
): Promise<EstadoPresenca> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const token = await tokenOuSair();
  const corpo = new FormData();
  for (const chave of ["data", "observacao", "latitude", "longitude"]) {
    const v = texto(form, chave);
    if (v) corpo.append(chave, v);
  }
  const foto = form.get("foto");
  if (foto instanceof File && foto.size > 0) {
    corpo.append("foto", foto, foto.name);
  }
  const resposta = await chamarApi("/api/presenca/confirmacao-dia/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
    tempoLimiteMs: 60_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha na confirmação do dia." };
  }
  refresh();
  return { ok: true, detalhe: "Confirmação registrada." };
}
