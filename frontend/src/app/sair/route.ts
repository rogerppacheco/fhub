import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO, COOKIE_REFRESH } from "@/lib/tokens";

/**
 * Encerramento da sessão. Sempre por navegação completa do navegador (formulário
 * ou redirecionamento), nunca por navegação interna do Next.js: a página nova
 * substitui o documento inteiro e nada do usuário anterior — telas mantidas
 * ocultas pelo roteador, estado de componentes — sobra para quem entrar depois.
 */

async function apagarCookies() {
  const jar = await cookies();
  jar.delete(COOKIE_ACESSO);
  jar.delete(COOKIE_REFRESH);
}

function irParaOLogin(status: 303 | 307) {
  // Destino relativo: quem resolve o endereço é o navegador, então não depende
  // de como o servidor enxerga o próprio host atrás do proxy da hospedagem.
  return new NextResponse(null, { status, headers: { Location: "/login" } });
}

/**
 * Saída pedida pelo usuário (item "Sair" do menu): invalida o refresh token na
 * API e apaga os cookies. Se a API não responder, a sessão local é encerrada do
 * mesmo jeito e o token expira sozinho.
 */
export async function POST() {
  const refresh = (await cookies()).get(COOKIE_REFRESH)?.value;
  if (refresh) {
    await chamarApi("/api/auth/logout/", { metodo: "POST", corpo: { refresh } });
  }
  await apagarCookies();
  return irParaOLogin(303);
}

/**
 * Descarte dos cookies quando a API recusa a sessão (token revogado, usuário
 * desativado). É para onde `exigirSessao` manda: um Server Component não pode
 * apagar cookies, e sem apagá-los o proxy devolveria o usuário do login para a
 * área interna, em laço.
 */
export async function GET() {
  await apagarCookies();
  return irParaOLogin(307);
}
