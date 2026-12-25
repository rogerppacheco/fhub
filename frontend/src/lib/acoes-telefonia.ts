"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import type { ConfigTelefoniaHibrida } from "./telefonia-hibrido";
import { COOKIE_ACESSO } from "./tokens";

export type ResultadoTelefonia = {
  ok?: boolean;
  erro?: string;
  status?: number;
  dados?: ConfigTelefoniaHibrida;
  teste?: { ok: boolean; mensagem: string; provedor?: string };
  chamadasAtivas?: number;
};

async function tokenObrigatorio(): Promise<string> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

function conflito(status: number, dados: unknown): number | undefined {
  if (status !== 409 || !dados || typeof dados !== "object") return undefined;
  const count = (dados as { chamadas_ativas_count?: unknown }).chamadas_ativas_count;
  return typeof count === "number" ? count : 0;
}

export async function obterTelefoniaPlataforma(empresaId: number): Promise<ResultadoTelefonia> {
  const res = await chamarApi<ConfigTelefoniaHibrida>(
    `/api/platform/tenants/${empresaId}/telefonia/`,
    { token: await tokenObrigatorio() },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) return { erro: mensagemDeErro(res.dados) ?? "Não foi possível carregar a telefonia.", status: res.status };
  return { ok: true, dados: res.dados, status: res.status };
}

export async function salvarTelefoniaPlataforma(
  empresaId: number,
  corpo: Record<string, unknown>,
): Promise<ResultadoTelefonia> {
  const res = await chamarApi<ConfigTelefoniaHibrida>(
    `/api/platform/tenants/${empresaId}/telefonia/`,
    { metodo: "PUT", corpo, token: await tokenObrigatorio() },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return {
      erro: mensagemDeErro(res.dados) ?? "Não foi possível salvar a telefonia.",
      status: res.status,
      chamadasAtivas: conflito(res.status, res.dados),
    };
  }
  return { ok: true, dados: res.dados, status: res.status };
}

export async function testarTelefoniaPlataforma(empresaId: number): Promise<ResultadoTelefonia> {
  const res = await chamarApi<{ ok: boolean; mensagem: string; provedor?: string }>(
    `/api/platform/tenants/${empresaId}/telefonia/testar/`,
    { metodo: "POST", corpo: {}, token: await tokenObrigatorio() },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) return { erro: mensagemDeErro(res.dados) ?? "Não foi possível testar as credenciais.", status: res.status };
  return { ok: true, teste: res.dados, status: res.status };
}

export async function obterTelefoniaTenant(slug: string): Promise<ResultadoTelefonia> {
  const res = await chamarApi<ConfigTelefoniaHibrida>("/api/crm/auditoria/ligacoes/config-telefonia/", {
    token: await tokenObrigatorio(),
    empresa: slug,
  });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) return { erro: mensagemDeErro(res.dados) ?? "Não foi possível carregar a telefonia.", status: res.status };
  return { ok: true, dados: res.dados, status: res.status };
}

export async function salvarTelefoniaTenant(
  slug: string,
  corpo: Record<string, unknown>,
): Promise<ResultadoTelefonia> {
  const res = await chamarApi<ConfigTelefoniaHibrida>("/api/crm/auditoria/ligacoes/config-telefonia/", {
    metodo: "PUT",
    corpo,
    token: await tokenObrigatorio(),
    empresa: slug,
  });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return {
      erro: mensagemDeErro(res.dados) ?? "Não foi possível salvar a telefonia.",
      status: res.status,
      chamadasAtivas: conflito(res.status, res.dados),
    };
  }
  return { ok: true, dados: res.dados, status: res.status };
}

export async function testarTelefoniaTenant(slug: string): Promise<ResultadoTelefonia> {
  const res = await chamarApi<{ ok: boolean; mensagem: string; provedor?: string }>(
    "/api/crm/auditoria/ligacoes/config-telefonia/testar/",
    { metodo: "POST", corpo: {}, token: await tokenObrigatorio(), empresa: slug },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) return { erro: mensagemDeErro(res.dados) ?? "Não foi possível testar as credenciais.", status: res.status };
  return { ok: true, teste: res.dados, status: res.status };
}
