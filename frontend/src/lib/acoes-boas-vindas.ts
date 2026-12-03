"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoAcaoBoasVindas = {
  ok?: boolean;
  erro?: string;
  detalhe?: string;
};

const ERRO_COM = "Não foi possível falar com o servidor agora.";
const ERRO_INESP = "Não foi possível concluir. Atualize a página.";
const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(form: FormData, nome: string) {
  return String(form.get(nome) ?? "").trim();
}

function falha(resposta: RespostaDaApi<unknown>): Pick<EstadoAcaoBoasVindas, "erro"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) return { erro: "Assinatura inativa." };
  if (resposta.status === 403) return { erro: "Sem permissão em Boas-vindas." };
  return { erro: mensagemDeErro(resposta.dados) || ERRO_COM };
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function agendarBoasVindas(
  _a: EstadoAcaoBoasVindas,
  form: FormData,
): Promise<EstadoAcaoBoasVindas> {
  const slug = texto(form, "slug");
  const data = texto(form, "data");
  if (!SLUG_VALIDO.test(slug) || !data) return { erro: ERRO_INESP };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/boas-vindas/agendar/", {
    metodo: "POST",
    corpo: { data },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  const dados = resposta.dados as { detail?: string; agendados?: number };
  refresh();
  return {
    ok: true,
    detalhe: dados.detail || `${dados.agendados ?? 0} agendado(s).`,
  };
}

export async function enviarUmBoasVindas(
  _a: EstadoAcaoBoasVindas,
  form: FormData,
): Promise<EstadoAcaoBoasVindas> {
  const slug = texto(form, "slug");
  const data = texto(form, "data");
  if (!SLUG_VALIDO.test(slug) || !data) return { erro: ERRO_INESP };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/boas-vindas/enviar/", {
    metodo: "POST",
    corpo: { data, offset: 0, limite: 1 },
    token,
    empresa: slug,
    tempoLimiteMs: 120_000,
  });
  if (!resposta.ok) return falha(resposta);
  const dados = resposta.dados as {
    enviados?: number;
    restantes?: number;
    erros?: unknown[];
  };
  refresh();
  if (dados.enviados) {
    return {
      ok: true,
      detalhe: `1 enviada. Restam ${dados.restantes ?? 0}.`,
    };
  }
  return {
    ok: true,
    detalhe: dados.erros?.length ? "Falha no envio." : "Nenhuma pendente.",
  };
}

export async function salvarStatusBoasVindas(
  _a: EstadoAcaoBoasVindas,
  form: FormData,
): Promise<EstadoAcaoBoasVindas> {
  const slug = texto(form, "slug");
  const id = Number(texto(form, "id"));
  const statusCodigo = texto(form, "status_codigo");
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(id) || id <= 0 || !statusCodigo) {
    return { erro: ERRO_INESP };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/boas-vindas/retornos/${id}/`, {
    metodo: "PATCH",
    corpo: { status_codigo: statusCodigo },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Status salvo." };
}
