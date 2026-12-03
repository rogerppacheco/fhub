import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type {
  AdiantamentosEsteira,
  FolhaComissao,
  HistoricoDetalhe,
  MotivoDaFalha,
  RelatorioComissionamento,
} from "./comissao-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type Resultado<T> = { ok: true; dados: T } | { ok: false; motivo: MotivoDaFalha };

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

function mapearFalha(status: number): MotivoDaFalha | "auth" | "not_found" {
  if (status === 401) return "auth";
  if (status === 404) return "not_found";
  if (status === 402) return "assinatura";
  if (status === 403) return "sem_permissao";
  return "indisponivel";
}

export async function obterFolhaComissao(
  slug: string,
  { mes, ano }: { mes?: number; ano?: number } = {},
): Promise<Resultado<FolhaComissao>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams();
  if (mes) params.set("mes", String(mes));
  if (ano) params.set("ano", String(ano));
  const qs = params.toString();
  const resposta = await chamarApi<FolhaComissao>(
    `/api/crm/comissionamento/folha/${qs ? `?${qs}` : ""}`,
    { token, empresa: slug, tempoLimiteMs: 180_000 },
  );
  if (!resposta.ok) {
    const motivo = mapearFalha(resposta.status);
    if (motivo === "auth") redirect("/sair");
    if (motivo === "not_found") notFound();
    // 503 com retry: devolve payload para a UI mostrar aviso
    if (resposta.status === 503 || resposta.status === 429) {
      return { ok: true, dados: (resposta.dados as FolhaComissao) || { erro: "Folha em processamento." } };
    }
    return { ok: false, motivo };
  }
  return { ok: true, dados: resposta.dados };
}

export async function obterAdiantamentosEsteira(
  slug: string,
  { mes, ano }: { mes: number; ano: number },
): Promise<Resultado<AdiantamentosEsteira>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<AdiantamentosEsteira>(
    `/api/crm/comissionamento/adiantamentos-esteira/?ano=${ano}&mes=${mes}`,
    { token, empresa: slug, tempoLimiteMs: 60_000 },
  );
  if (!resposta.ok) {
    const motivo = mapearFalha(resposta.status);
    if (motivo === "auth") redirect("/sair");
    if (motivo === "not_found") notFound();
    return { ok: false, motivo };
  }
  return { ok: true, dados: resposta.dados };
}

export async function obterHistoricoPagamentos(
  slug: string,
  { mes, ano }: { mes: number; ano: number },
): Promise<Resultado<RelatorioComissionamento>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<RelatorioComissionamento>(
    `/api/crm/comissionamento/?ano=${ano}&mes=${mes}`,
    { token, empresa: slug, tempoLimiteMs: 60_000 },
  );
  if (!resposta.ok) {
    const motivo = mapearFalha(resposta.status);
    if (motivo === "auth") redirect("/sair");
    if (motivo === "not_found") notFound();
    return { ok: false, motivo };
  }
  return { ok: true, dados: resposta.dados };
}

export async function obterHistoricoDetalhe(
  slug: string,
  { mes, ano }: { mes: number; ano: number },
): Promise<Resultado<HistoricoDetalhe>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<HistoricoDetalhe>(
    `/api/crm/comissionamento/historico-detalhe/?ano=${ano}&mes=${mes}`,
    { token, empresa: slug, tempoLimiteMs: 60_000 },
  );
  if (!resposta.ok) {
    const motivo = mapearFalha(resposta.status);
    if (motivo === "auth") redirect("/sair");
    if (motivo === "not_found") notFound();
    return { ok: false, motivo };
  }
  return { ok: true, dados: resposta.dados };
}

/** Status Fechado/Aberto do mês via relatório (existência de PagamentoComissao). */
export async function obterStatusFechamentoMes(
  slug: string,
  { mes, ano }: { mes: number; ano: number },
): Promise<"Fechado" | "Aberto"> {
  const hist = await obterHistoricoPagamentos(slug, { mes, ano });
  if (!hist.ok) return "Aberto";
  const chave = `${mes}/${ano}`;
  const row = (hist.dados.historico_pagamentos || []).find(
    (h) => String(h.ano_mes || "") === chave || String(h.ano_mes || "") === `${String(mes).padStart(2, "0")}/${ano}`,
  );
  return String(row?.status || "").toLowerCase() === "fechado" ? "Fechado" : "Aberto";
}
