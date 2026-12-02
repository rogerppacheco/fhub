import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi } from "./api";
import type { EmpresaDaPlataforma, PlanoDeAssinatura } from "./plataforma-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type DadosDaPlataforma =
  | { ok: true; empresas: EmpresaDaPlataforma[]; planos: PlanoDeAssinatura[] }
  | { ok: false };

/**
 * Empresas (ativas e inativas) e planos de assinatura, para a tela da Diretoria.
 *
 * A API só responde a usuário global; qualquer recusa que não seja de sessão
 * vira "indisponível", porque a tela só é montada para quem a sessão diz ser global.
 */
export async function carregarPlataforma(): Promise<DadosDaPlataforma> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const [empresas, planos] = await Promise.all([
    chamarApi<EmpresaDaPlataforma[]>("/api/plataforma/empresas/", { token }),
    chamarApi<PlanoDeAssinatura[]>("/api/plataforma/planos/", { token }),
  ]);
  if (empresas.status === 401 || planos.status === 401) redirect("/sair");
  if (!empresas.ok || !planos.ok) return { ok: false };
  return { ok: true, empresas: empresas.dados, planos: planos.dados };
}
