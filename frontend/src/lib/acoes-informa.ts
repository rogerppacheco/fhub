"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoInforma = { ok?: boolean; erro?: string; detalhe?: string };

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(form: FormData, nome: string) {
  return String(form.get(nome) ?? "").trim();
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function criarComunicado(
  _a: EstadoInforma,
  form: FormData,
): Promise<EstadoInforma> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const token = await tokenOuSair();
  const corpo: Record<string, unknown> = {
    titulo: texto(form, "titulo"),
    mensagem: texto(form, "mensagem"),
    data_programada: texto(form, "data_programada"),
    hora_programada: texto(form, "hora_programada") || "10:00",
  };
  const perfil = texto(form, "perfil");
  if (perfil) corpo.perfil = perfil;
  const canal = texto(form, "canal");
  if (canal) corpo.canal = canal;
  const resposta = await chamarApi("/api/crm/comunicados/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
    tempoLimiteMs: 60_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao criar comunicado." };
  }
  refresh();
  return { ok: true, detalhe: "Comunicado criado." };
}
