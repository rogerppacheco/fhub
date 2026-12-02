import { NextResponse, type NextRequest } from "next/server";

import { renovarTokens } from "@/lib/renovacao";
import {
  COOKIE_ACESSO,
  COOKIE_REFRESH,
  opcoesDoCookie,
  tokenVigente,
  type Tokens,
} from "@/lib/tokens";

/** Renova o token de acesso quando faltar menos que isto para ele expirar. */
const FOLGA_DO_ACESSO_EM_SEGUNDOS = 60;

const ROTA_DE_LOGIN = "/login";
const ROTA_DE_SAIDA = "/sair";

/**
 * Porta de entrada de toda navegação.
 *
 * - Mantém a sessão viva: renova o token de acesso perto de expirar e entrega os
 *   cookies novos tanto ao navegador quanto à renderização desta requisição.
 * - Faz a triagem das rotas: sem sessão, só o login abre; com sessão, o login e
 *   a raiz levam para a escolha da empresa.
 *
 * É uma checagem otimista, feita só com o que está nos cookies. Quem autoriza de
 * fato é a API, consultada em `lib/sessao.ts` a cada página.
 */
export async function proxy(request: NextRequest) {
  // A saída cuida dos próprios cookies. Renovar aqui criaria um refresh token
  // novo que ela não conheceria — e que continuaria válido depois de sair.
  if (request.nextUrl.pathname === ROTA_DE_SAIDA) return NextResponse.next();

  const acesso = request.cookies.get(COOKIE_ACESSO)?.value;
  const refresh = request.cookies.get(COOKIE_REFRESH)?.value;

  let autenticado = tokenVigente(acesso, FOLGA_DO_ACESSO_EM_SEGUNDOS);
  let novos: Tokens | null = null;

  if (!autenticado && tokenVigente(refresh)) {
    novos = await renovarTokens(refresh!);
    // Se a renovação falhar mas o acesso ainda valer por alguns segundos, segue com ele.
    autenticado = novos !== null || tokenVigente(acesso);
  }

  const { pathname, search } = request.nextUrl;
  const noLogin = pathname === ROTA_DE_LOGIN;

  let resposta: NextResponse;
  if (!autenticado && !noLogin) {
    const destino = request.nextUrl.clone();
    destino.pathname = ROTA_DE_LOGIN;
    destino.search = "";
    if (pathname !== "/") destino.searchParams.set("proximo", pathname + search);
    resposta = NextResponse.redirect(destino);
  } else if (autenticado && (noLogin || pathname === "/")) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/empresas";
    destino.search = "";
    resposta = NextResponse.redirect(destino);
  } else {
    if (novos) {
      // A renderização desta mesma requisição já precisa enxergar os tokens novos.
      request.cookies.set(COOKIE_ACESSO, novos.acesso);
      request.cookies.set(COOKIE_REFRESH, novos.refresh);
    }
    resposta = NextResponse.next({ request: { headers: request.headers } });
  }

  if (novos) {
    resposta.cookies.set(COOKIE_ACESSO, novos.acesso, opcoesDoCookie(novos.acesso));
    resposta.cookies.set(COOKIE_REFRESH, novos.refresh, opcoesDoCookie(novos.refresh));
  } else if (!autenticado && (acesso || refresh)) {
    resposta.cookies.delete(COOKIE_ACESSO);
    resposta.cookies.delete(COOKIE_REFRESH);
  }

  return resposta;
}

export const config = {
  // Tudo, menos arquivos internos do Next.js e arquivos estáticos com extensão.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.[a-zA-Z0-9]+$).*)"],
};
