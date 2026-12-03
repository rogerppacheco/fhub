import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type Motivo = "sem_permissao" | "assinatura" | "indisponivel";
export type Resultado<T> = { ok: true; dados: T } | { ok: false; motivo: Motivo };

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

function falha(status: number): Motivo | "auth" {
  if (status === 401) return "auth";
  if (status === 402) return "assinatura";
  if (status === 403) return "sem_permissao";
  return "indisponivel";
}

async function getJson<T>(slug: string, caminho: string, tempo = 60_000): Promise<Resultado<T>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<T>(caminho, { token, empresa: slug, tempoLimiteMs: tempo });
  if (!resposta.ok) {
    const m = falha(resposta.status);
    if (m === "auth") redirect("/sair");
    return { ok: false, motivo: m };
  }
  return { ok: true, dados: resposta.dados };
}

export type DashboardQualidade = {
  mes?: string;
  label?: string;
  kpis?: Record<string, number | string>;
  filas?: Record<string, number>;
  contratos?: Array<Record<string, unknown>>;
  total?: number;
  page?: number;
  total_pages?: number;
  error?: string;
  [chave: string]: unknown;
};

export async function obterDashboardQualidade(slug: string, mes: string, extras: Record<string, string> = {}) {
  const qs = new URLSearchParams({ mes, ...extras });
  return getJson<DashboardQualidade>(slug, `/api/qualidade/dashboard/?${qs}`);
}

export async function obterDashboardFpdNio(slug: string, mes: string) {
  return getJson<Record<string, unknown>>(slug, `/api/qualidade/dashboard-fpd-nio/?mes=${encodeURIComponent(mes)}`);
}

export async function obterFaltamNoCrm(slug: string, mes: string) {
  return getJson<{ resultados?: unknown[]; results?: unknown[]; itens?: unknown[] } | unknown[]>(
    slug,
    `/api/qualidade/faltam-no-crm/?mes=${encodeURIComponent(mes)}`,
  );
}

export async function obterEnviosCobranca(slug: string) {
  return getJson<{ resultados?: unknown[]; results?: unknown[]; envios?: unknown[] } | unknown[]>(
    slug,
    `/api/qualidade/cobranca/envios/`,
  );
}

export async function obterPeriodosQualidade(slug: string) {
  return getJson<Record<string, unknown>>(slug, `/api/qualidade/periodos/`);
}

export async function obterFocoTratamento(slug: string) {
  return getJson<{ indicador?: string; segmento?: string }>(
    slug,
    `/api/qualidade/foco-tratamento/`,
  );
}

export async function obterStatusTratamento(slug: string) {
  return getJson<{ status?: Array<{ id: number; nome: string; cor?: string }> } | Array<{ id: number; nome: string }>>(
    slug,
    `/api/qualidade/status-tratamento/`,
  );
}
