import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type {
  ConfigEsteira,
  ContadoresEsteira,
  MotivoDaFalha,
  VendaEsteira,
} from "./esteira-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type Listagem<T> =
  | { ok: true; itens: T[]; total?: number }
  | { ok: false; motivo: MotivoDaFalha };
export type Detalhe<T> = { ok: true; item: T } | { ok: false; motivo: MotivoDaFalha };

type Pagina<T> = { results: T[]; next: string | null; count?: number };

export type FiltrosEsteira = {
  flow?: string;
  search?: string;
  status?: string;
  page?: number;
  pageSize?: number;
  dataAgendamentoDia?: string;
  periodoAgendamento?: string;
  statusAgendamento?: string;
  tipoPendencia?: string;
  motivoPendencia?: string;
  statusEsteiraId?: string;
  dataInicio?: string;
  dataFim?: string;
  vendedorId?: string;
  view?: string;
};

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

function falha(status: number): MotivoDaFalha {
  if (status === 402) return "assinatura";
  if (status === 403) return "sem_permissao";
  return "indisponivel";
}

export async function listarVendasEsteira(
  slug: string,
  filtros: FiltrosEsteira = {},
): Promise<Listagem<VendaEsteira>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams();
  params.set("flow", filtros.flow || "esteira");
  params.set("modo", "esteira_tabela");
  if (filtros.view) params.set("view", filtros.view);
  if (filtros.search) params.set("search", filtros.search);
  if (filtros.status) params.set("status", filtros.status);
  if (filtros.dataAgendamentoDia) params.set("data_agendamento_dia", filtros.dataAgendamentoDia);
  if (filtros.periodoAgendamento) params.set("periodo_agendamento", filtros.periodoAgendamento);
  if (filtros.statusAgendamento) params.set("status_agendamento", filtros.statusAgendamento);
  if (filtros.tipoPendencia) params.set("tipo_pendencia", filtros.tipoPendencia);
  if (filtros.motivoPendencia) params.set("motivo_pendencia", filtros.motivoPendencia);
  if (filtros.statusEsteiraId) params.set("status_esteira_id", filtros.statusEsteiraId);
  if (filtros.dataInicio) params.set("data_inicio", filtros.dataInicio);
  if (filtros.dataFim) params.set("data_fim", filtros.dataFim);
  if (filtros.vendedorId) params.set("vendedor_id", filtros.vendedorId);
  params.set("page", String(filtros.page || 1));
  params.set("page_size", String(filtros.pageSize || 50));

  const resposta = await chamarApi<VendaEsteira[] | Pagina<VendaEsteira>>(
    `/api/crm/vendas/?${params}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    if (resposta.status === 404) notFound();
    return { ok: false, motivo: falha(resposta.status) };
  }
  if (Array.isArray(resposta.dados)) return { ok: true, itens: resposta.dados };
  return {
    ok: true,
    itens: resposta.dados.results,
    total: resposta.dados.count,
  };
}

export async function obterContadoresEsteira(slug: string): Promise<Detalhe<ContadoresEsteira>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<ContadoresEsteira>("/api/crm/vendas/esteira-contadores/", {
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { ok: false, motivo: falha(resposta.status) };
  }
  return { ok: true, item: resposta.dados };
}

export async function obterConfigEsteira(slug: string): Promise<Detalhe<ConfigEsteira>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<ConfigEsteira>("/api/crm/esteira/config/", {
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { ok: false, motivo: falha(resposta.status) };
  }
  return { ok: true, item: resposta.dados };
}

export async function obterGestaoAproveitamento(
  slug: string,
  opts: { mes?: string; vendedorId?: string } = {},
): Promise<Detalhe<Record<string, unknown>>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams();
  if (opts.mes) params.set("mes_referencia", opts.mes);
  if (opts.vendedorId) params.set("vendedor_id", opts.vendedorId);
  const q = params.toString();
  const resposta = await chamarApi<Record<string, unknown>>(
    `/api/crm/esteira/gestao-aproveitamento/${q ? `?${q}` : ""}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { ok: false, motivo: falha(resposta.status) };
  }
  return { ok: true, item: resposta.dados };
}

export async function obterChurnTratamento(
  slug: string,
  opts: Record<string, string> = {},
): Promise<Detalhe<Record<string, unknown>>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(opts)) {
    if (v) params.set(k, v);
  }
  const q = params.toString();
  const resposta = await chamarApi<Record<string, unknown>>(
    `/api/crm/esteira/churn-tratamento/${q ? `?${q}` : ""}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { ok: false, motivo: falha(resposta.status) };
  }
  return { ok: true, item: resposta.dados };
}

export async function obterRelatorioTempoEsteira(
  slug: string,
  data?: string,
): Promise<Detalhe<Record<string, unknown>>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams({ modulo: "ESTEIRA" });
  if (data) params.set("data", data);
  const resposta = await chamarApi<Record<string, unknown>>(
    `/api/crm/tratamento/relatorio/?${params}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { ok: false, motivo: falha(resposta.status) };
  }
  return { ok: true, item: resposta.dados };
}
