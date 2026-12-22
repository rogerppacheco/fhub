import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type {
  EtapaErroAjudaGc,
  FormaDePagamento,
  MotivoDaFalha,
  MotivoPendencia,
  Operadora,
  Plano,
  StatusAgendamento,
  StatusDeVenda,
} from "./cadastros-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type Listagem<T> = { ok: true; itens: T[] } | { ok: false; motivo: MotivoDaFalha };

type Pagina<T> = { results: T[]; next: string | null };

/** Trava para uma listagem que não para de devolver "próxima página". */
const MAXIMO_DE_PAGINAS = 10;
const TAMANHO_PAGINA_CATALOGO = 200;

/**
 * Lista completa de um cadastro da empresa `slug`.
 *
 * Pede `page_size=200` para buscar em 1 única viagem HTTP nas rotas paginadas;
 * rotas sem paginação (`pagination_class = None`) ignoram o parâmetro.
 */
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

export function listarOperadoras(slug: string) {
  return listar<Operadora>(slug, "/api/crm/operadoras/?incluir_inativos=1");
}

export async function listarPlanos(slug: string): Promise<Listagem<Plano>> {
  const lista = await listar<Plano>(slug, "/api/crm/planos/?incluir_inativos=1");
  if (lista.ok) {
    // A API não ordena os planos; a tela mostra por operadora e, dentro dela, por nome.
    lista.itens.sort(
      (a, b) =>
        a.operadora_nome.localeCompare(b.operadora_nome, "pt-BR") ||
        a.nome.localeCompare(b.nome, "pt-BR", { numeric: true }),
    );
  }
  return lista;
}

export function listarFormasDePagamento(slug: string) {
  return listar<FormaDePagamento>(slug, "/api/crm/formas-pagamento/?incluir_inativos=1");
}

export function listarStatus(slug: string) {
  return listar<StatusDeVenda>(slug, "/api/crm/status/");
}

export function listarMotivosPendencia(slug: string) {
  return listar<MotivoPendencia>(slug, "/api/crm/motivos-pendencia/");
}

export function listarStatusAgendamento(slug: string) {
  return listar<StatusAgendamento>(slug, "/api/crm/status-agendamento/");
}

export function listarEtapasErroAjudaGc(slug: string) {
  return listar<EtapaErroAjudaGc>(slug, "/api/crm/etapas-erro-ajuda-gc/");
}
