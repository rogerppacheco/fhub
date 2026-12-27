import { NextResponse, type NextRequest } from "next/server";

import { renovarTokens } from "@/lib/renovacao";
import {
  COOKIE_ATIVIDADE,
  idleMs,
  minutosIdle,
  refreshBloqueadoPorAtividade,
} from "@/lib/sessao-inatividade";
import {
  COOKIE_ACESSO,
  COOKIE_ACESSO_PLATAFORMA,
  COOKIE_REFRESH,
  COOKIE_REFRESH_PLATAFORMA,
  ehTokenImpersonation,
  opcoesDoCookie,
  tokenVigente,
  type Tokens,
} from "@/lib/tokens";

/** Renova o token de acesso quando faltar menos que isto para ele expirar. */
const FOLGA_DO_ACESSO_EM_SEGUNDOS = 60;

const ROTA_DE_LOGIN = "/login";
const ROTA_DE_SAIDA = "/sair";

function rotaPublicaConfirmacao(pathname: string): boolean {
  return pathname.startsWith("/confirmar/") || pathname.startsWith("/api/publico/confirmacao/");
}

function cabecalhosConfirmacao(resposta: NextResponse): NextResponse {
  resposta.headers.set("X-Robots-Tag", "noindex, nofollow");
  resposta.headers.set("Referrer-Policy", "no-referrer");
  resposta.headers.set("Cache-Control", "no-store");
  return resposta;
}

/**
 * Porta de entrada de toda navegação.
 *
 * - Mantém a sessão viva: renova o token de acesso perto de expirar e entrega os
 *   cookies novos tanto ao navegador quanto à renderização desta requisição.
 * - Em modo Impersonation: nunca tenta renovar o token temporário (30 min).
 *   Quando ele expira e existem cookies de restauração da plataforma, restaura
 *   automaticamente a sessão original da plataforma e redireciona para
 *   `/platform/tenants`.
 * - Faz a triagem das rotas: sem sessão, só o login abre; com sessão, o login e
 *   a raiz levam para a escolha da empresa.
 */
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === ROTA_DE_SAIDA) return NextResponse.next();
  // A rota responde 401 sem sessão; o redirect para /login esconderia esse status.
  if (request.nextUrl.pathname === "/api/sessao/renovar") return NextResponse.next();
  // O BFF do assistente responde 401 sem sessão; o redirect esconderia esse status.
  if (request.nextUrl.pathname.startsWith("/api/assistente")) return NextResponse.next();
  if (rotaPublicaConfirmacao(request.nextUrl.pathname)) {
    return cabecalhosConfirmacao(NextResponse.next());
  }

  const acesso = request.cookies.get(COOKIE_ACESSO)?.value;
  const refresh = request.cookies.get(COOKIE_REFRESH)?.value;
  const acessoPlataforma = request.cookies.get(COOKIE_ACESSO_PLATAFORMA)?.value;
  const refreshPlataforma = request.cookies.get(COOKIE_REFRESH_PLATAFORMA)?.value;
  const ipCliente =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    undefined;
  const emImpersonation = ehTokenImpersonation(acesso) || Boolean(acessoPlataforma || refreshPlataforma);

  // Ajuste #3: expiração do JWT de Impersonation (30 min) -> restaura sessão da plataforma
  // automaticamente sem tentar refresh no token de impersonation.
  if (emImpersonation) {
    const impersonationVigente = ehTokenImpersonation(acesso) && tokenVigente(acesso);
    if (impersonationVigente) {
      return NextResponse.next({ request: { headers: request.headers } });
    }

    if (acessoPlataforma || refreshPlataforma) {
      let novoAcesso = tokenVigente(acessoPlataforma, FOLGA_DO_ACESSO_EM_SEGUNDOS)
        ? acessoPlataforma!
        : null;
      let novoRefresh = refreshPlataforma ?? null;

      if (!novoAcesso && tokenVigente(refreshPlataforma)) {
        const renovado = await renovarTokens(refreshPlataforma!, ipCliente);
        if (renovado) {
          novoAcesso = renovado.acesso;
          novoRefresh = renovado.refresh;
        } else if (tokenVigente(acessoPlataforma)) {
          novoAcesso = acessoPlataforma!;
        }
      }

      const destino = request.nextUrl.clone();
      destino.search = "";
      if (novoAcesso) {
        destino.pathname = "/platform/tenants";
        const resposta = NextResponse.redirect(destino);
        resposta.cookies.set(COOKIE_ACESSO, novoAcesso, opcoesDoCookie(novoAcesso));
        if (novoRefresh && tokenVigente(novoRefresh)) {
          resposta.cookies.set(COOKIE_REFRESH, novoRefresh, opcoesDoCookie(novoRefresh));
        } else {
          resposta.cookies.delete(COOKIE_REFRESH);
        }
        resposta.cookies.delete(COOKIE_ACESSO_PLATAFORMA);
        resposta.cookies.delete(COOKIE_REFRESH_PLATAFORMA);
        return resposta;
      }

      destino.pathname = ROTA_DE_LOGIN;
      const resposta = NextResponse.redirect(destino);
      resposta.cookies.delete(COOKIE_ACESSO);
      resposta.cookies.delete(COOKIE_REFRESH);
      resposta.cookies.delete(COOKIE_ACESSO_PLATAFORMA);
      resposta.cookies.delete(COOKIE_REFRESH_PLATAFORMA);
      return resposta;
    }
  }

  let autenticado = tokenVigente(acesso, FOLGA_DO_ACESSO_EM_SEGUNDOS);
  let novos: Tokens | null = null;
  const ocioso = refreshBloqueadoPorAtividade(
    request.cookies.get(COOKIE_ATIVIDADE)?.value,
    Date.now(),
    idleMs(minutosIdle(process.env.NEXT_PUBLIC_SESSION_IDLE_MINUTES)),
  );

  // Aba esquecida, cookie ausente ou timestamp inválido não renovam a credencial.
  // Enquanto o acesso ainda vale, a página abre e o navegador grava a atividade.
  if (!ocioso && !autenticado && tokenVigente(refresh)) {
    novos = await renovarTokens(refresh!, ipCliente);
    autenticado = novos !== null || tokenVigente(acesso);
  }
  if (ocioso) {
    autenticado = tokenVigente(acesso);
  }

  const { pathname, search } = request.nextUrl;
  const noLogin = pathname === ROTA_DE_LOGIN;

  let resposta: NextResponse;
  if (!autenticado && !noLogin) {
    const destino = request.nextUrl.clone();
    destino.pathname = ROTA_DE_LOGIN;
    destino.search = "";
    if (pathname !== "/") destino.searchParams.set("proximo", pathname + search);
    if (ocioso) destino.searchParams.set("motivo", "inatividade");
    resposta = NextResponse.redirect(destino);
  } else if (autenticado && (noLogin || pathname === "/")) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/empresas";
    destino.search = "";
    resposta = NextResponse.redirect(destino);
  } else {
    if (novos) {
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
    resposta.cookies.delete(COOKIE_ATIVIDADE);
  }

  return resposta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.[a-zA-Z0-9]+$).*)"],
};
