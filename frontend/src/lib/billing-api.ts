import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi } from "./api";
import type { MeuPlanoPayload } from "./billing-modelos";
import { COOKIE_ACESSO } from "./tokens";

export async function carregarMeuPlano(slug: string): Promise<MeuPlanoPayload | null> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const res = await chamarApi<MeuPlanoPayload>("/api/billing/meu-plano/", {
    token,
    empresa: slug,
  });
  if (res.status === 401) redirect("/sair");
  return res.ok ? res.dados : null;
}
