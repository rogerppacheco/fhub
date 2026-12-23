import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type { MotivoDaFalha, OpcaoSimples, UsuarioDaEmpresa } from "./usuarios-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type Listagem<T> = { ok: true; itens: T[] } | { ok: false; motivo: MotivoDaFalha };

export type ListagemPaginada<T> =
  | {
      ok: true;
      itens: T[];
      total: number;
      pagina: number;
      tamanhoPagina: number;
      temAnterior: boolean;
      temProxima: boolean;
    }
  | { ok: false; motivo: MotivoDaFalha };

type Pagina<T> = {
  count?: number;
  results: T[];
  next: string | null;
  previous?: string | null;
};

const MAXIMO_DE_PAGINAS = 10;
const TAMANHO_PAGINA_CATALOGO = 200;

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

export function listarUsuarios(slug: string) {
  return listar<UsuarioDaEmpresa>(slug, "/api/usuarios/");
}

export type FiltrosUsuarios = {
  pagina?: number;
  tamanhoPagina?: number;
  busca?: string;
  canal?: string;
  cluster?: string;
  mostrarInativos?: boolean;
};

/** Paginação server-side real de `/api/usuarios/` com filtros sincronizados na URL. */
export async function listarUsuariosPaginado(
  slug: string,
  filtros: FiltrosUsuarios = {},
): Promise<ListagemPaginada<UsuarioDaEmpresa>> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const pagina = Math.max(1, filtros.pagina ?? 1);
  const tamanhoPagina = Math.min(Math.max(10, filtros.tamanhoPagina ?? 25), 100);

  const qs = new URLSearchParams();
  qs.set("page", String(pagina));
  qs.set("page_size", String(tamanhoPagina));
  if (!filtros.mostrarInativos) qs.set("is_active", "true");
  if (filtros.busca?.trim()) qs.set("search", filtros.busca.trim());
  if (filtros.canal?.trim()) qs.set("canal", filtros.canal.trim());
  if (filtros.cluster?.trim()) qs.set("cluster", filtros.cluster.trim());

  const resposta = await chamarApi<UsuarioDaEmpresa[] | Pagina<UsuarioDaEmpresa>>(
    `/api/usuarios/?${qs.toString()}`,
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
    const total = resposta.dados.length;
    const inicio = (pagina - 1) * tamanhoPagina;
    const itens = resposta.dados.slice(inicio, inicio + tamanhoPagina);
    return {
      ok: true,
      itens,
      total,
      pagina,
      tamanhoPagina,
      temAnterior: pagina > 1,
      temProxima: inicio + itens.length < total,
    };
  }

  const dados = resposta.dados;
  const itens = dados.results ?? [];
  const total = typeof dados.count === "number" ? dados.count : itens.length;
  return {
    ok: true,
    itens,
    total,
    pagina,
    tamanhoPagina,
    temAnterior: Boolean(dados.previous) || pagina > 1,
    temProxima: Boolean(dados.next),
  };
}

/** Endpoint leve para selects de usuários ativos (evita `page_size=500`). */
export async function listarUsuariosSelect(
  slug: string,
): Promise<Listagem<OpcaoSimples & { username?: string }>> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi<
    Array<{ id: number; username?: string; nome?: string; nome_completo?: string }>
  >("/api/usuarios/ativos_para_select/", { token, empresa: slug });

  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    if (resposta.status === 402) return { ok: false, motivo: "assinatura" };
    if (resposta.status === 403) return { ok: false, motivo: "sem_permissao" };
    return { ok: false, motivo: "indisponivel" };
  }

  const lista = Array.isArray(resposta.dados) ? resposta.dados : [];
  return {
    ok: true,
    itens: lista.map((u) => ({
      id: u.id,
      username: u.username,
      nome: u.nome_completo?.trim() || u.nome?.trim() || u.username || `#${u.id}`,
    })),
  };
}
