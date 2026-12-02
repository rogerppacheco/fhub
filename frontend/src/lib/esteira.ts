import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type {
  ChurnTratamento,
  ConfigEsteira,
  ContadoresEsteira,
  FilaEsteira,
  GestaoAproveitamento,
  JobStatusEsteira,
  MotivoDaFalha,
  VendaFilaEsteira,
} from "./esteira-modelos";
import type { RelatorioTempo } from "./auditoria-modelos";
import { COOKIE_ACESSO } from "./tokens";
import type { VendaResumo } from "./vendas-modelos";

export type Resultado<T> = { ok: true; dados: T } | { ok: false; motivo: MotivoDaFalha };

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

function motivoDaResposta(status: number): MotivoDaFalha | "sair" | "nao_encontrado" {
  if (status === 401) return "sair";
  if (status === 404) return "nao_encontrado";
  if (status === 402) return "assinatura";
  if (status === 403) return "sem_permissao";
  return "indisponivel";
}

function tratarFalha(status: number): Resultado<never> {
  const motivo = motivoDaResposta(status);
  if (motivo === "sair") redirect("/sair");
  if (motivo === "nao_encontrado") notFound();
  return { ok: false, motivo };
}

export async function obterContadoresEsteira(slug: string): Promise<Resultado<ContadoresEsteira>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<ContadoresEsteira>(
    "/api/crm/vendas/esteira-contadores/?view=geral",
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function listarFilaEsteira(
  slug: string,
  {
    page = 1,
    pageSize = 50,
    statusEsteiraId,
    statusFiltro,
    q,
    dataAgendamento,
    periodo,
    tipoPendencia,
    motivoPendenciaId,
    statusAgendamentoId,
    dataInicio,
    dataFim,
    vendedorId,
    tipoData,
    view,
  }: {
    page?: number;
    pageSize?: number;
    statusEsteiraId?: string;
    statusFiltro?: "pendentes" | "agendados" | "instaladas" | "vendas_totais";
    q?: string;
    dataAgendamento?: string;
    periodo?: string;
    tipoPendencia?: string;
    motivoPendenciaId?: string;
    statusAgendamentoId?: string;
    dataInicio?: string;
    dataFim?: string;
    vendedorId?: string;
    tipoData?: string;
    view?: string;
  } = {},
): Promise<Resultado<FilaEsteira>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
    flow: "esteira",
    view: view || "geral",
  });
  if (statusEsteiraId) params.set("status_esteira_id", statusEsteiraId);
  if (statusFiltro === "pendentes") params.set("status", "PENDENTE");
  if (statusFiltro === "agendados") params.set("status", "AGENDADO");
  if (statusFiltro === "instaladas") params.set("status", "INSTALADA");
  if (statusFiltro === "vendas_totais") params.set("status", "VENDAS_TOTAIS");
  if (q) params.set("search", q);
  if (dataAgendamento) params.set("data_agendamento", dataAgendamento);
  if (periodo) params.set("periodo_agendamento", periodo);
  if (tipoPendencia) params.set("tipo_pendencia", tipoPendencia);
  if (motivoPendenciaId) params.set("motivo_pendencia_id", motivoPendenciaId);
  if (statusAgendamentoId) params.set("status_agendamento_id", statusAgendamentoId);
  if (dataInicio) params.set("data_inicio", dataInicio);
  if (dataFim) params.set("data_fim", dataFim);
  if (vendedorId) params.set("vendedor_id", vendedorId);
  if (tipoData) params.set("tipo_data", tipoData);

  const resposta = await chamarApi<FilaEsteira | VendaFilaEsteira[]>(
    `/api/crm/vendas/?${params}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);

  if (Array.isArray(resposta.dados)) {
    return {
      ok: true,
      dados: {
        count: resposta.dados.length,
        next: null,
        previous: null,
        results: resposta.dados,
      },
    };
  }
  return {
    ok: true,
    dados: {
      count: resposta.dados.count ?? resposta.dados.results?.length ?? 0,
      next: resposta.dados.next ?? null,
      previous: resposta.dados.previous ?? null,
      results: resposta.dados.results ?? [],
    },
  };
}

export async function obterVendaEsteira(
  slug: string,
  id: number,
): Promise<Resultado<VendaResumo & VendaFilaEsteira>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<VendaResumo & VendaFilaEsteira>(`/api/crm/vendas/${id}/`, {
    token,
    empresa: slug,
  });
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function obterGestaoAproveitamento(
  slug: string,
  mes?: string,
): Promise<Resultado<GestaoAproveitamento>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams();
  if (mes) params.set("mes", mes);
  const qs = params.toString();
  const resposta = await chamarApi<GestaoAproveitamento>(
    `/api/crm/esteira/gestao-aproveitamento/${qs ? `?${qs}` : ""}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function obterChurnTratamento(
  slug: string,
  { mes, situacao }: { mes?: string; situacao?: string } = {},
): Promise<Resultado<ChurnTratamento>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams();
  if (mes) params.set("mes", mes);
  if (situacao) params.set("situacao_nio", situacao);
  const qs = params.toString();
  const resposta = await chamarApi<ChurnTratamento>(
    `/api/crm/esteira/churn-tratamento/${qs ? `?${qs}` : ""}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function obterTempoEsteira(
  slug: string,
  data?: string,
): Promise<Resultado<RelatorioTempo>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams({ modulo: "ESTEIRA" });
  if (data) params.set("data", data);
  const resposta = await chamarApi<RelatorioTempo>(
    `/api/crm/tratamento/relatorio/?${params}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function obterConfigEsteira(slug: string): Promise<Resultado<ConfigEsteira>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<ConfigEsteira>("/api/crm/esteira/config/", {
    token,
    empresa: slug,
  });
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function obterStatusConsultaPap(slug: string): Promise<Resultado<JobStatusEsteira>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<JobStatusEsteira>(
    "/api/crm/esteira/consulta-status-pap/status/",
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function obterStatusNioReagendamento(
  slug: string,
): Promise<Resultado<JobStatusEsteira>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<JobStatusEsteira>(
    "/api/crm/esteira/nio-reagendamento/status/",
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}
