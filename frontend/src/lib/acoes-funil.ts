"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoAcaoFunil = {
  ok?: boolean;
  erro?: string;
  detalhe?: string;
};

const ERRO_DE_COMUNICACAO =
  "Não foi possível falar com o servidor agora. Tente novamente em instantes.";
const ERRO_INESPERADO = "Não foi possível concluir. Atualize a página e tente novamente.";
const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

function falha(resposta: RespostaDaApi<unknown>): Pick<EstadoAcaoFunil, "erro"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "A assinatura desta empresa não está ativa." };
  }
  if (resposta.status === 403) return { erro: "Sem permissão no Funil." };
  if (resposta.status === 400) {
    return { erro: mensagemDeErro(resposta.dados) || ERRO_INESPERADO };
  }
  return { erro: mensagemDeErro(resposta.dados) || ERRO_DE_COMUNICACAO };
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function dispararTemplatesMassa(
  _a: EstadoAcaoFunil,
  form: FormData,
): Promise<EstadoAcaoFunil> {
  const slug = texto(form, "slug");
  const aba = texto(form, "aba") || "INTERESSE";
  const modo = texto(form, "modo") || "FILTROS";
  const idsRaw = texto(form, "ids");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };

  const corpo: Record<string, unknown> = { aba, modo };
  if (modo === "IDS" && idsRaw) {
    corpo.ids = idsRaw
      .split(",")
      .map((x) => Number(x.trim()))
      .filter((n) => Number.isFinite(n) && n > 0);
  }

  const token = await tokenOuSair();
  const resposta = await chamarApi<{ detail?: string; lote_id?: number }>(
    "/api/crm/funil-templates/disparo-massa/",
    { metodo: "POST", corpo, token, empresa: slug },
  );
  if (!resposta.ok) return falha(resposta);
  refresh();
  return {
    ok: true,
    detalhe:
      mensagemDeErro(resposta.dados) ||
      (resposta.dados && "lote_id" in resposta.dados
        ? `Lote #${(resposta.dados as { lote_id?: number }).lote_id} iniciado.`
        : "Disparo iniciado."),
  };
}

export async function salvarConfigDisparoFunil(
  _a: EstadoAcaoFunil,
  form: FormData,
): Promise<EstadoAcaoFunil> {
  const slug = texto(form, "slug");
  const aba = texto(form, "aba") || "INTERESSE";
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const corpo = {
    aba,
    ativo: texto(form, "ativo") === "on",
    limite_diario: Number(texto(form, "limite_diario") || 0) || undefined,
    limite_por_ciclo: Number(texto(form, "limite_por_ciclo") || 0) || undefined,
    hora_inicio: texto(form, "hora_inicio") || undefined,
    hora_fim: texto(form, "hora_fim") || undefined,
  };
  const resposta = await chamarApi("/api/crm/funil-templates/config-disparo/", {
    metodo: "PUT",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Configuração salva." };
}

export async function assertivaMatchLote(
  _a: EstadoAcaoFunil,
  form: FormData,
): Promise<EstadoAcaoFunil> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/funil-venda-wpp/historico-pap/assertiva-match-lote/", {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: mensagemDeErro(resposta.dados) || "Match Assertiva iniciado." };
}

export async function dispararMailingLote(
  _a: EstadoAcaoFunil,
  form: FormData,
): Promise<EstadoAcaoFunil> {
  const slug = texto(form, "slug");
  const loteId = Number(texto(form, "lote_id"));
  if (!SLUG_VALIDO.test(slug) || !loteId) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/mailings/${loteId}/disparo/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: mensagemDeErro(resposta.dados) || `Disparo do lote #${loteId} iniciado.` };
}

export async function dispararMailingElegiveis(
  _a: EstadoAcaoFunil,
  form: FormData,
): Promise<EstadoAcaoFunil> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const incluirFalhas = texto(form, "incluir_falhas") === "true";
  const resposta = await chamarApi("/api/crm/mailings/disparo-elegiveis/", {
    metodo: "POST",
    corpo: { incluir_falhas: incluirFalhas },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return {
    ok: true,
    detalhe: mensagemDeErro(resposta.dados) || "Disparo de elegíveis iniciado.",
  };
}
