import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type { Cliente, MotivoDaFalha } from "./clientes-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type Detalhe<T> = { ok: true; item: T } | { ok: false; motivo: MotivoDaFalha };

export type FiltrosClientes = {
  pagina?: number;
  tamanhoPagina?: number;
  busca?: string;
};

export type ListagemClientesPaginada =
  | {
      ok: true;
      itens: Cliente[];
      total: number;
      pagina: number;
      tamanhoPagina: number;
      temAnterior: boolean;
      temProxima: boolean;
    }
  | { ok: false; motivo: MotivoDaFalha };

type PaginaClientes = {
  count?: number;
  next: string | null;
  previous: string | null;
  results: Cliente[];
};

const TAMANHO_PAGINA_PADRAO = 50;

/**
 * Listagem paginada server-side de clientes (1 única chamada HTTP),
 * com suporte a `page`, `page_size` e `search` via query string.
 */
export async function listarClientes(
  slug: string,
  filtros: FiltrosClientes = {},
): Promise<ListagemClientesPaginada> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const pagina = Math.max(1, Number(filtros.pagina || 1));
  const tamanhoPagina = Math.max(
    10,
    Math.min(200, Number(filtros.tamanhoPagina || TAMANHO_PAGINA_PADRAO)),
  );

  const params = new URLSearchParams();
  params.set("page", String(pagina));
  params.set("page_size", String(tamanhoPagina));
  const busca = filtros.busca?.trim();
  if (busca) params.set("search", busca);

  const resposta = await chamarApi<Cliente[] | PaginaClientes>(
    `/api/crm/clientes/?${params.toString()}`,
    { token, empresa: slug },
  );

  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    if (resposta.status === 404) {
      // Página fora do intervalo: devolve página vazia em vez de 404 para a listagem.
      if (pagina > 1) {
        return {
          ok: true,
          itens: [],
          total: 0,
          pagina,
          tamanhoPagina,
          temAnterior: pagina > 1,
          temProxima: false,
        };
      }
      notFound();
    }
    if (resposta.status === 402) return { ok: false, motivo: "assinatura" };
    if (resposta.status === 403) return { ok: false, motivo: "sem_permissao" };
    return { ok: false, motivo: "indisponivel" };
  }

  if (Array.isArray(resposta.dados)) {
    return {
      ok: true,
      itens: resposta.dados,
      total: resposta.dados.length,
      pagina: 1,
      tamanhoPagina,
      temAnterior: false,
      temProxima: false,
    };
  }

  const results = resposta.dados.results ?? [];
  return {
    ok: true,
    itens: results,
    total: Number(resposta.dados.count ?? results.length),
    pagina,
    tamanhoPagina,
    temAnterior: Boolean(resposta.dados.previous),
    temProxima: Boolean(resposta.dados.next),
  };
}

export async function obterCliente(slug: string, id: number): Promise<Detalhe<Cliente>> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi<Cliente>(`/api/crm/clientes/${id}/`, {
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
