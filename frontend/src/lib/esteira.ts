import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type {
  ContadoresEsteira,
  FilaEsteira,
  MotivoDaFalha,
  VendaFilaEsteira,
} from "./esteira-modelos";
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
    statusEsteiraId,
    statusFiltro,
  }: {
    page?: number;
    statusEsteiraId?: string;
    statusFiltro?: "pendentes" | "agendados";
  } = {},
): Promise<Resultado<FilaEsteira>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams({
    page: String(page),
    flow: "esteira",
    view: "geral",
  });
  if (statusEsteiraId) params.set("status_esteira_id", statusEsteiraId);
  if (statusFiltro === "pendentes") params.set("status", "PENDENTE");
  if (statusFiltro === "agendados") params.set("status", "AGENDADO");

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
