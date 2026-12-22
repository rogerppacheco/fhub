import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type { MotivoDaFalha, UsuarioDaEmpresa } from "./usuarios-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type Listagem<T> = { ok: true; itens: T[] } | { ok: false; motivo: MotivoDaFalha };

type Pagina<T> = { results: T[]; next: string | null };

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
