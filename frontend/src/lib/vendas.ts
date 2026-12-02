import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type { DashboardResumo, MotivoDaFalha, VendaResumo } from "./vendas-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type Listagem<T> = { ok: true; itens: T[] } | { ok: false; motivo: MotivoDaFalha };
export type Detalhe<T> = { ok: true; item: T } | { ok: false; motivo: MotivoDaFalha };

type Pagina<T> = { results: T[]; next: string | null };

const MAXIMO_DE_PAGINAS = 50;

export type FiltrosVendas = {
  view?: "minhas_vendas" | "geral";
  search?: string;
  dataInicio?: string;
  dataFim?: string;
  status?: string;
  consultorId?: string;
};

async function listar<T>(slug: string, caminho: string): Promise<Listagem<T>> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const itens: T[] = [];
  for (let pagina = 1; pagina <= MAXIMO_DE_PAGINAS; pagina++) {
    const separador = caminho.includes("?") ? "&" : "?";
    const resposta = await chamarApi<T[] | Pagina<T>>(
      pagina === 1 ? caminho : `${caminho}${separador}page=${pagina}`,
      { token, empresa: slug },
    );

    if (!resposta.ok) {
      if (resposta.status === 401) redirect("/sair");
      if (resposta.status === 404) notFound();
      if (resposta.status === 402) return { ok: false, motivo: "assinatura" };
      if (resposta.status === 403) return { ok: false, motivo: "sem_permissao" };
      return { ok: false, motivo: "indisponivel" };
    }

    if (Array.isArray(resposta.dados)) return { ok: true, itens: resposta.dados };
    itens.push(...resposta.dados.results);
    if (!resposta.dados.next) break;
  }
  return { ok: true, itens };
}

export function listarVendas(slug: string, filtros: FiltrosVendas = {}) {
  const params = new URLSearchParams();
  params.set("view", filtros.view || "minhas_vendas");
  if (filtros.search) params.set("search", filtros.search);
  if (filtros.dataInicio) params.set("data_inicio", filtros.dataInicio);
  if (filtros.dataFim) params.set("data_fim", filtros.dataFim);
  if (filtros.status) params.set("status", filtros.status);
  if (filtros.consultorId) params.set("consultor_id", filtros.consultorId);
  return listar<VendaResumo>(slug, `/api/crm/vendas/?${params}`);
}

export async function obterVenda(slug: string, id: number): Promise<Detalhe<VendaResumo>> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi<VendaResumo>(`/api/crm/vendas/${id}/`, {
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    if (resposta.status === 404) notFound();
    if (resposta.status === 402) return { ok: false, motivo: "assinatura" };
    if (resposta.status === 403) return { ok: false, motivo: "sem_permissao" };
    return { ok: false, motivo: "indisponivel" };
  }
  return { ok: true, item: resposta.dados };
}

export async function obterDashboardResumo(
  slug: string,
  opts: { dataInicio?: string; dataFim?: string } = {},
): Promise<Detalhe<DashboardResumo>> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  const params = new URLSearchParams();
  if (opts.dataInicio) params.set("data_inicio", opts.dataInicio);
  if (opts.dataFim) params.set("data_fim", opts.dataFim);
  const q = params.toString();
  const resposta = await chamarApi<DashboardResumo>(
    `/api/crm/dashboard-resumo/${q ? `?${q}` : ""}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    if (resposta.status === 402) return { ok: false, motivo: "assinatura" };
    if (resposta.status === 403) return { ok: false, motivo: "sem_permissao" };
    return { ok: false, motivo: "indisponivel" };
  }
  return { ok: true, item: resposta.dados };
}

export type VendedorOpcao = { id: number; username: string; first_name?: string; last_name?: string };

export function listarVendedores(slug: string) {
  return listar<VendedorOpcao>(slug, "/api/crm/lista-vendedores/");
}
