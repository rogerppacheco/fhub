"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoControleTts = {
  ok?: boolean;
  erro?: string;
  detalhe?: string;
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

/** Ciclo: null → tratado → nao_vendas → null (DELETE). */
export async function alternarTratadoTts(
  _a: EstadoControleTts,
  form: FormData,
): Promise<EstadoControleTts> {
  const slug = texto(form, "slug");
  const matricula = texto(form, "matricula_vendedor");
  const data = texto(form, "data");
  const atual = texto(form, "tipo_atual");
  if (!SLUG_VALIDO.test(slug) || !matricula || !data) {
    return { erro: "Dados inválidos." };
  }
  const token = await tokenOuSair();
  let proximo: string | null = "tratado";
  if (atual === "tratado") proximo = "nao_vendas";
  else if (atual === "nao_vendas") proximo = null;

  if (proximo === null) {
    const resposta = await chamarApi(
      `/api/crm/controle-tts/tratado/?matricula_vendedor=${encodeURIComponent(matricula)}&data=${encodeURIComponent(data)}`,
      { metodo: "DELETE", token, empresa: slug },
    );
    if (!resposta.ok) {
      if (resposta.status === 401) redirect("/sair");
      return { erro: mensagemDeErro(resposta.dados) || "Falha ao desmarcar." };
    }
    refresh();
    return { ok: true, detalhe: "Marcação removida." };
  }

  const resposta = await chamarApi("/api/crm/controle-tts/tratado/", {
    metodo: "POST",
    corpo: { matricula_vendedor: matricula, data, tipo: proximo },
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao marcar." };
  }
  refresh();
  return {
    ok: true,
    detalhe: proximo === "tratado" ? "Venda registrada." : "Não foi possível ter vendas.",
  };
}
