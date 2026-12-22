import "server-only";

import { urlDaApi } from "./tokens";

const TEMPO_LIMITE_MS = 15_000;

export type RespostaDaApi<T> =
  | { ok: true; status: number; dados: T }
  /** `status` 0 indica que a API não respondeu (rede, tempo limite). */
  | { ok: false; status: number; dados: unknown };

type Opcoes = {
  metodo?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  corpo?: unknown;
  /** Token de acesso do usuário (JWT). */
  token?: string;
  /** Slug da empresa em que a chamada opera (cabeçalho X-Tenant-Slug). */
  empresa?: string;
  /** IP real do cliente (encaminhado via X-Forwarded-For pelo BFF). */
  ipCliente?: string;
  /** Tempo limite em ms (padrão 15s; folha de comissão pode precisar ~180s). */
  tempoLimiteMs?: number;
};

/**
 * Chamada à API Django feita pelo servidor do Next.js.
 *
 * Nunca lança exceção por resposta de erro ou falha de rede: devolve `ok: false`
 * para quem chamou decidir o que mostrar ao usuário.
 */
export async function chamarApi<T>(
  caminho: string,
  { metodo = "GET", corpo, token, empresa, ipCliente, tempoLimiteMs }: Opcoes = {},
): Promise<RespostaDaApi<T>> {
  const headers: Record<string, string> = { Accept: "application/json" };
  const ehFormData = typeof FormData !== "undefined" && corpo instanceof FormData;
  // FormData: o fetch define o boundary; JSON: Content-Type explícito.
  if (corpo !== undefined && !ehFormData) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  if (empresa) headers["X-Tenant-Slug"] = empresa;
  if (ipCliente) headers["X-Forwarded-For"] = ipCliente;

  let resposta: Response;
  try {
    resposta = await fetch(`${urlDaApi()}${caminho}`, {
      method: metodo,
      headers,
      body:
        corpo === undefined
          ? undefined
          : ehFormData
            ? (corpo as FormData)
            : JSON.stringify(corpo),
      cache: "no-store",
      signal: AbortSignal.timeout(tempoLimiteMs ?? TEMPO_LIMITE_MS),
    });
  } catch {
    return { ok: false, status: 0, dados: null };
  }

  let dados: unknown = null;
  try {
    dados = await resposta.json();
  } catch {
    // Resposta sem corpo JSON (204, página de erro do servidor).
  }

  if (!resposta.ok) return { ok: false, status: resposta.status, dados };
  return { ok: true, status: resposta.status, dados: dados as T };
}

/** Primeira mensagem legível de um erro de validação do DRF, se houver. */
export function mensagemDeErro(dados: unknown): string | null {
  if (typeof dados === "string") return dados;
  if (Array.isArray(dados)) {
    for (const item of dados) {
      const mensagem = mensagemDeErro(item);
      if (mensagem) return mensagem;
    }
    return null;
  }
  if (typeof dados === "object" && dados !== null) {
    for (const valor of Object.values(dados)) {
      const mensagem = mensagemDeErro(valor);
      if (mensagem) return mensagem;
    }
  }
  return null;
}
