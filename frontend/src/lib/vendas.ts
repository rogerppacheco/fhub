import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type {
  ContagensStatusVendas,
  DashboardResumo,
  MotivoDaFalha,
  VendaResumo,
} from "./vendas-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type Listagem<T> = { ok: true; itens: T[] } | { ok: false; motivo: MotivoDaFalha };
export type Detalhe<T> = { ok: true; item: T } | { ok: false; motivo: MotivoDaFalha };

export type ListagemVendasPaginada =
  | {
      ok: true;
      itens: VendaResumo[];
      total: number;
      pagina: number;
      tamanhoPagina: number;
      temProxima: boolean;
      temAnterior: boolean;
      contagensStatus: ContagensStatusVendas;
    }
  | { ok: false; motivo: MotivoDaFalha };

type Pagina<T> = {
  count?: number;
  results: T[];
  next: string | null;
  previous?: string | null;
  contagens_status?: Partial<ContagensStatusVendas>;
};

const MAXIMO_DE_PAGINAS = 10;
const TAMANHO_PAGINA_CATALOGO = 200;
export const TAMANHO_PAGINA_VENDAS = 50;

export type FiltrosVendas = {
  view?: "minhas_vendas" | "geral";
  search?: string;
  dataInicio?: string;
  dataFim?: string;
  /** Quando `"todos"`, consulta toda a base sem forçar o padrão do mês atual. */
  periodo?: "todos" | string;
  status?: string;
  consultorId?: string;
  pagina?: number;
  tamanhoPagina?: number;
};

async function listar<T>(slug: string, caminho: string): Promise<Listagem<T>> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const itens: T[] = [];
  const sepBase = caminho.includes("?") ? "&" : "?";
  const caminhoComTamanho = caminho.includes("page_size=")
    ? caminho
    : `${caminho}${sepBase}page_size=${TAMANHO_PAGINA_CATALOGO}`;

  for (let pagina = 1; pagina <= MAXIMO_DE_PAGINAS; pagina++) {
    const separador = caminhoComTamanho.includes("?") ? "&" : "?";
    const resposta = await chamarApi<T[] | Pagina<T>>(
      pagina === 1 ? caminhoComTamanho : `${caminhoComTamanho}${separador}page=${pagina}`,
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

/**
 * Listagem paginada no servidor (1 única chamada HTTP em `modo=tabela`) com
 * contagens de status calculadas em SQL pelo backend.
 */
export async function listarVendas(
  slug: string,
  filtros: FiltrosVendas = {},
): Promise<ListagemVendasPaginada> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const pagina = Math.max(1, Number(filtros.pagina || 1));
  const tamanhoPagina = Math.max(
    10,
    Math.min(100, Number(filtros.tamanhoPagina || TAMANHO_PAGINA_VENDAS)),
  );

  const params = new URLSearchParams();
  params.set("view", filtros.view || "minhas_vendas");
  params.set("modo", "tabela");
  params.set("page", String(pagina));
  params.set("page_size", String(tamanhoPagina));
  if (filtros.search) params.set("search", filtros.search);
  if (filtros.dataInicio) params.set("data_inicio", filtros.dataInicio);
  if (filtros.dataFim) params.set("data_fim", filtros.dataFim);
  if (filtros.periodo === "todos") params.set("periodo", "todos");
  if (filtros.status) params.set("status", filtros.status);
  if (filtros.consultorId) params.set("consultor_id", filtros.consultorId);

  const resposta = await chamarApi<VendaResumo[] | Pagina<VendaResumo>>(
    `/api/crm/vendas/?${params}`,
    { token, empresa: slug },
  );

  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    if (resposta.status === 404) notFound();
    if (resposta.status === 402) return { ok: false, motivo: "assinatura" };
    if (resposta.status === 403) return { ok: false, motivo: "sem_permissao" };
    return { ok: false, motivo: "indisponivel" };
  }

  if (Array.isArray(resposta.dados)) {
    const itens = resposta.dados;
    return {
      ok: true,
      itens,
      total: itens.length,
      pagina: 1,
      tamanhoPagina,
      temProxima: false,
      temAnterior: false,
      contagensStatus: {
        "": itens.length,
        PENDENC: 0,
        AGENDADO: 0,
        INSTALADA: 0,
        CANCELAD: 0,
      },
    };
  }

  const dados = resposta.dados;
  const cs = dados.contagens_status ?? {};
  const total = typeof dados.count === "number" ? dados.count : dados.results.length;
  return {
    ok: true,
    itens: dados.results,
    total,
    pagina,
    tamanhoPagina,
    temProxima: Boolean(dados.next),
    temAnterior: Boolean(dados.previous) || pagina > 1,
    contagensStatus: {
      "": typeof cs[""] === "number" ? cs[""] : total,
      PENDENC: typeof cs.PENDENC === "number" ? cs.PENDENC : 0,
      AGENDADO: typeof cs.AGENDADO === "number" ? cs.AGENDADO : 0,
      INSTALADA: typeof cs.INSTALADA === "number" ? cs.INSTALADA : 0,
      CANCELAD: typeof cs.CANCELAD === "number" ? cs.CANCELAD : 0,
    },
  };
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
  params.set("incluir_detalhes", "0");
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
