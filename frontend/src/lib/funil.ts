import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type {
  ConfigDisparoFunil,
  MailingLoteResumo,
  MotivoDaFalha,
  PedidoHistoricoPap,
  TentativaFunilWpp,
} from "./funil-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type Resultado<T> = { ok: true; dados: T } | { ok: false; motivo: MotivoDaFalha };

type Pagina<T> = { results: T[]; next: string | null; count?: number };

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

function tratarFalha(status: number): Resultado<never> {
  if (status === 401) redirect("/sair");
  if (status === 404) notFound();
  if (status === 402) return { ok: false, motivo: "assinatura" };
  if (status === 403) return { ok: false, motivo: "sem_permissao" };
  return { ok: false, motivo: "indisponivel" };
}

async function listarPaginado<T>(slug: string, caminho: string): Promise<Resultado<T[]>> {
  const token = await tokenOuSair();
  const itens: T[] = [];
  for (let pagina = 1; pagina <= 20; pagina++) {
    const sep = caminho.includes("?") ? "&" : "?";
    const resposta = await chamarApi<T[] | Pagina<T>>(
      pagina === 1 ? caminho : `${caminho}${sep}page=${pagina}`,
      { token, empresa: slug },
    );
    if (!resposta.ok) return tratarFalha(resposta.status);
    if (Array.isArray(resposta.dados)) return { ok: true, dados: resposta.dados };
    itens.push(...(resposta.dados.results ?? []));
    if (!resposta.dados.next) break;
  }
  return { ok: true, dados: itens };
}

export function listarPedidosHistoricoPap(slug: string, tipo?: string) {
  const qs = tipo ? `?tipo_venda=${encodeURIComponent(tipo)}` : "";
  return listarPaginado<PedidoHistoricoPap>(
    slug,
    `/api/crm/funil-venda-wpp/historico-pap/pedidos/${qs}`,
  );
}

export function listarTentativasFunil(slug: string) {
  return listarPaginado<TentativaFunilWpp>(slug, "/api/crm/funil-venda-wpp/tentativas/");
}

export function listarMailings(slug: string) {
  return listarPaginado<MailingLoteResumo>(slug, "/api/crm/mailings/");
}

export function listarMailingsFunil(slug: string) {
  return listarPaginado<Record<string, unknown>>(slug, "/api/crm/mailings/funil/");
}

export function listarChurnFunil(slug: string) {
  return listarPaginado<Record<string, unknown>>(
    slug,
    "/api/crm/esteira/churn-tratamento/",
  );
}

export function listarRepescagemBio(slug: string) {
  return listarPaginado<Record<string, unknown>>(slug, "/api/crm/repescagem-bio/");
}

export async function obterConfigDisparo(
  slug: string,
  aba: string,
): Promise<Resultado<ConfigDisparoFunil>> {
  const token = await tokenOuSair();
  const resposta = await chamarApi<ConfigDisparoFunil>(
    `/api/crm/funil-templates/config-disparo/?aba=${encodeURIComponent(aba)}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) return tratarFalha(resposta.status);
  return { ok: true, dados: resposta.dados };
}
