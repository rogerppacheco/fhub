import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type {
  FilaAuditoria,
  HistoricoLigacoes,
  ListaInclusao,
  LigacaoHistorico,
  MotivoDaFalha,
  RelatorioTempo,
  ResumoAuditoria,
  VendaFilaAuditoria,
} from "./auditoria-modelos";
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

export async function listarFilaAuditoria(
  slug: string,
  {
    page = 1,
    statusTratamentoId,
    dataInicio,
    dataFim,
  }: {
    page?: number;
    statusTratamentoId?: string;
    dataInicio?: string;
    dataFim?: string;
  } = {},
): Promise<Resultado<FilaAuditoria>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams({ page: String(page), modo: "auditoria_fila" });
  if (statusTratamentoId) params.set("status_tratamento_id", statusTratamentoId);
  if (dataInicio) params.set("data_inicio", dataInicio);
  if (dataFim) params.set("data_fim", dataFim);

  const resposta = await chamarApi<FilaAuditoria | VendaFilaAuditoria[]>(
    `/api/crm/vendas/pendentes_auditoria/?${params}`,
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
        contagem_status: [],
      },
    };
  }
  return {
    ok: true,
    dados: {
      ...resposta.dados,
      contagem_status: resposta.dados.contagem_status ?? [],
      results: resposta.dados.results ?? [],
    },
  };
}

export async function obterResumoAuditoria(slug: string): Promise<Resultado<ResumoAuditoria>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<ResumoAuditoria>("/api/crm/vendas/resumo_auditoria/", {
    token,
    empresa: slug,
  });
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function listarInclusoes(
  slug: string,
  { status = "" }: { status?: string } = {},
): Promise<Resultado<ListaInclusao>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams({ page_size: "100" });
  if (status) params.set("status", status);
  const resposta = await chamarApi<ListaInclusao>(
    `/api/crm/auditoria/inclusao-viabilidade/?${params}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function obterRelatorioTempo(
  slug: string,
  { data, modulo = "AUDITORIA" }: { data?: string; modulo?: string } = {},
): Promise<Resultado<RelatorioTempo>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams({ modulo });
  if (data) params.set("data", data);
  const resposta = await chamarApi<RelatorioTempo>(`/api/crm/tratamento/relatorio/?${params}`, {
    token,
    empresa: slug,
  });
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function listarHistoricoLigacoes(
  slug: string,
  {
    q = "",
    page = 1,
    dataInicio,
    dataFim,
  }: { q?: string; page?: number; dataInicio?: string; dataFim?: string } = {},
): Promise<Resultado<HistoricoLigacoes>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams({
    page: String(page),
    page_size: "25",
  });
  if (q.trim()) params.set("q", q.trim());
  if (dataInicio) params.set("data_inicio", dataInicio);
  if (dataFim) params.set("data_fim", dataFim);

  const resposta = await chamarApi<HistoricoLigacoes>(
    `/api/crm/auditoria/ligacoes/historico/?${params}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function obterVendaAuditoria(
  slug: string,
  id: number,
): Promise<Resultado<VendaResumo & VendaFilaAuditoria>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<VendaResumo & VendaFilaAuditoria>(`/api/crm/vendas/${id}/`, {
    token,
    empresa: slug,
  });
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export async function listarLigacoesDaVenda(
  slug: string,
  vendaId: number,
): Promise<Resultado<LigacaoHistorico[]>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<{ results: LigacaoHistorico[] }>(
    `/api/crm/auditoria/ligacoes/${vendaId}/`,
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados.results ?? [] };
}

export type OpcoesLigacao = {
  voice_provider?: string;
  provider?: string;
  suporta_webrtc?: boolean;
  sonax_ramais?: Array<number | string>;
  zenvia_source_numbers?: string[];
};

export async function obterOpcoesLigacao(slug: string): Promise<Resultado<OpcoesLigacao>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<OpcoesLigacao>("/api/crm/auditoria/ligacoes/opcoes/", {
    token,
    empresa: slug,
  });
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}

export type ContextoPedidoAjudaGc = {
  etapas?: Array<{ id?: number; nome: string; ordem?: number }>;
  nome_gc?: string;
  email_gc?: string;
  telefone_gc?: string;
  login_bo?: string;
  login_vendedor?: string;
  cpf_cnpj_cliente?: string;
  numero_pedido?: string;
  contato?: string;
};

export async function obterContextoPedidoAjudaGc(
  slug: string,
  vendaId: number,
): Promise<Resultado<ContextoPedidoAjudaGc>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams({
    origem: "auditoria",
    venda_id: String(vendaId),
  });
  const resposta = await chamarApi<ContextoPedidoAjudaGc>(
    `/api/crm/pedido-ajuda-gc/contexto/?${params}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}
