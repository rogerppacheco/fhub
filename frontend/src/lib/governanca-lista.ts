import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type MotivoLista = "sem_permissao" | "assinatura" | "indisponivel";
export type ListaOk<T> = { ok: true; itens: T[] } | { ok: false; motivo: MotivoLista };

type Pagina<T> = { results: T[]; next: string | null };

const MAX_PAGINAS = 10;
const TAMANHO_PAGINA_GOVERNANCA = 200;

export function listaDe(dados: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(dados)) return dados as Array<Record<string, unknown>>;
  if (dados && typeof dados === "object") {
    const r = (dados as { results?: unknown[] }).results;
    if (Array.isArray(r)) return r as Array<Record<string, unknown>>;
  }
  return [];
}

export async function listarGovernanca<T = Record<string, unknown>>(
  slug: string,
  caminho: string,
): Promise<ListaOk<T>> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const itens: T[] = [];
  const sepBase = caminho.includes("?") ? "&" : "?";
  const caminhoComTamanho = caminho.includes("page_size=")
    ? caminho
    : `${caminho}${sepBase}page_size=${TAMANHO_PAGINA_GOVERNANCA}`;

  for (let pagina = 1; pagina <= MAX_PAGINAS; pagina++) {
    const sep = caminhoComTamanho.includes("?") ? "&" : "?";
    const resposta = await chamarApi<T[] | Pagina<T>>(
      pagina === 1 ? caminhoComTamanho : `${caminhoComTamanho}${sep}page=${pagina}`,
      { token, empresa: slug },
    );
    if (!resposta.ok) {
      if (resposta.status === 401) redirect("/sair");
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

export async function obterGovernanca<T>(
  slug: string,
  caminho: string,
): Promise<{ ok: true; dados: T } | { ok: false; motivo: MotivoLista }> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  const resposta = await chamarApi<T>(caminho, { token, empresa: slug });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    if (resposta.status === 402) return { ok: false, motivo: "assinatura" };
    if (resposta.status === 403) return { ok: false, motivo: "sem_permissao" };
    return { ok: false, motivo: "indisponivel" };
  }
  return { ok: true, dados: resposta.dados };
}
