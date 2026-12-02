import "server-only";

import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type { Sessao } from "./modelos";
import { COOKIE_ACESSO } from "./tokens";

/** A API não respondeu ou respondeu algo inesperado ao consultar a sessão. */
export class ApiIndisponivel extends Error {
  constructor(status: number) {
    super(`A API do Fhub não respondeu à consulta da sessão (status ${status}).`);
    this.name = "ApiIndisponivel";
  }
}

/**
 * Sessão do usuário, consultada na API a cada requisição (uma vez por requisição).
 *
 * Devolve `null` sem cookie de acesso ou quando a API recusa o token. É a API que
 * diz quem é o usuário e em quais empresas ele opera: nada vem do navegador.
 */
export const obterSessao = cache(async (): Promise<Sessao | null> => {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) return null;

  const resposta = await chamarApi<Sessao>("/api/auth/sessao/", { token });
  if (resposta.ok) return resposta.dados;
  if (resposta.status === 401) return null;
  throw new ApiIndisponivel(resposta.status);
});

/**
 * Sessão obrigatória: sem ela, vai para o login; com troca de senha pendente,
 * vai para a troca — a menos que a própria tela de troca esteja chamando.
 *
 * Sem sessão o destino é `/sair`, que apaga os cookies antes do login: se a API
 * recusou um token que ainda parece válido, o proxy não pode continuar tratando
 * o navegador como autenticado.
 */
export async function exigirSessao({ permitirTrocaPendente = false } = {}) {
  const sessao = await obterSessao();
  if (!sessao) redirect("/sair");
  if (sessao.usuario.obriga_troca_senha && !permitirTrocaPendente) {
    redirect("/trocar-senha");
  }
  return sessao;
}

/**
 * Sessão e empresa do slug da URL. Slug de empresa em que o usuário não opera
 * (ou que não existe) responde como página não encontrada.
 */
export async function exigirEmpresa(slug: string) {
  const sessao = await exigirSessao();
  const empresa = sessao.empresas.find((item) => item.slug === slug);
  if (!empresa) notFound();
  return { sessao, empresa };
}
