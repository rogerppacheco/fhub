import { urlDaApi, type Tokens } from "./tokens";

/**
 * Renovação do token de acesso, usada pelo `proxy.ts`.
 *
 * A API gira o refresh token a cada renovação e invalida o anterior. Como o
 * navegador dispara várias requisições ao mesmo tempo (página, prefetches), duas
 * delas chegariam com o mesmo refresh token: a primeira renovaria e a segunda
 * seria recusada, derrubando a sessão. Por isso o resultado de cada renovação
 * fica guardado por alguns segundos, indexado pelo refresh token que a pediu, e
 * as requisições seguintes com o mesmo token reaproveitam a resposta.
 *
 * O registro vive na memória deste processo. Com mais de uma instância do
 * frontend, a requisição que cair em outra instância teria de fazer login de novo.
 */

const VALIDADE_DO_REGISTRO_MS = 60_000;
const TEMPO_LIMITE_MS = 10_000;

type Registro = {
  resultado: Promise<Tokens | null>;
  expiraEm: number;
};

const renovacoes = new Map<string, Registro>();

function descartarVencidos(agora: number) {
  for (const [chave, registro] of renovacoes) {
    if (registro.expiraEm <= agora) renovacoes.delete(chave);
  }
}

async function pedirNovosTokens(refresh: string, ipCliente?: string): Promise<Tokens | null> {
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (ipCliente) headers["X-Forwarded-For"] = ipCliente;

    const resposta = await fetch(`${urlDaApi()}/api/auth/token/refresh/`, {
      method: "POST",
      headers,
      body: JSON.stringify({ refresh }),
      cache: "no-store",
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
    if (!resposta.ok) return null;
    const dados: unknown = await resposta.json();
    if (typeof dados !== "object" || dados === null) return null;
    const { access, refresh: novoRefresh } = dados as Record<string, unknown>;
    if (typeof access !== "string" || typeof novoRefresh !== "string") return null;
    return { acesso: access, refresh: novoRefresh };
  } catch {
    return null;
  }
}

/** Troca `refresh` por um novo par de tokens; `null` se a API recusar ou não responder. */
export function renovarTokens(refresh: string, ipCliente?: string): Promise<Tokens | null> {
  const agora = Date.now();
  descartarVencidos(agora);

  const existente = renovacoes.get(refresh);
  if (existente) return existente.resultado;

  const resultado = pedirNovosTokens(refresh, ipCliente);
  renovacoes.set(refresh, { resultado, expiraEm: agora + VALIDADE_DO_REGISTRO_MS });
  return resultado;
}
