/**
 * Tokens da API guardados em cookies httpOnly do próprio frontend.
 *
 * O navegador nunca lê os tokens: quem fala com a API Django é o servidor do
 * Next.js (Server Components, Server Actions e o proxy). Este módulo não importa
 * nada de `next/headers` para poder ser usado também pelo `proxy.ts`.
 */

export const COOKIE_ACESSO = "fhub_acesso";
export const COOKIE_REFRESH = "fhub_refresh";

export type Tokens = {
  acesso: string;
  refresh: string;
};

/** URL da API Django, sem barra no final. Só o servidor a usa. */
export function urlDaApi() {
  const url = process.env.FHUB_API_URL || process.env.NEXT_PUBLIC_API_URL;
  if (!url) {
    throw new Error(
      "Defina FHUB_API_URL (ou NEXT_PUBLIC_API_URL) com o endereço da API do Fhub.",
    );
  }
  return url.replace(/\/+$/, "");
}

/**
 * Instante de expiração (em segundos, epoch) declarado no JWT, ou `null`.
 *
 * A assinatura NÃO é conferida aqui: o valor só serve para decidir quando
 * renovar o token e por quanto tempo guardar o cookie. Quem valida o token, a
 * cada chamada, é a API.
 */
export function expiracaoDoToken(token: string | undefined): number | null {
  if (!token) return null;
  const partes = token.split(".");
  if (partes.length !== 3) return null;
  try {
    const dados: unknown = JSON.parse(
      Buffer.from(partes[1], "base64url").toString("utf8"),
    );
    if (typeof dados === "object" && dados !== null && "exp" in dados) {
      const exp = (dados as { exp: unknown }).exp;
      return typeof exp === "number" ? exp : null;
    }
    return null;
  } catch {
    return null;
  }
}

/** Indica se o token ainda vale por pelo menos `folgaEmSegundos`. */
export function tokenVigente(token: string | undefined, folgaEmSegundos = 0) {
  const exp = expiracaoDoToken(token);
  return exp !== null && exp - folgaEmSegundos > Date.now() / 1000;
}

/** Opções do cookie de um token: some do navegador junto com a validade dele. */
export function opcoesDoCookie(token: string) {
  const exp = expiracaoDoToken(token);
  const restante = exp === null ? 0 : Math.floor(exp - Date.now() / 1000);
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: Math.max(restante, 0),
  };
}
