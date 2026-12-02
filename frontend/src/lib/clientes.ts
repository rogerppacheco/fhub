import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type { Cliente, MotivoDaFalha } from "./clientes-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type Listagem<T> = { ok: true; itens: T[] } | { ok: false; motivo: MotivoDaFalha };
export type Detalhe<T> = { ok: true; item: T } | { ok: false; motivo: MotivoDaFalha };

type Pagina<T> = { results: T[]; next: string | null };

const MAXIMO_DE_PAGINAS = 50;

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

export function listarClientes(slug: string) {
  return listar<Cliente>(slug, "/api/crm/clientes/");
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
