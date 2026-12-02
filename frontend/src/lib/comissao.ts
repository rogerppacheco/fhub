import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import type { FolhaComissao, MotivoDaFalha } from "./comissao-modelos";
import { COOKIE_ACESSO } from "./tokens";

export type Resultado<T> = { ok: true; dados: T } | { ok: false; motivo: MotivoDaFalha };

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function obterFolhaComissao(
  slug: string,
  { mes, ano }: { mes?: number; ano?: number } = {},
): Promise<Resultado<FolhaComissao>> {
  const token = await tokenOuSair();
  const params = new URLSearchParams();
  if (mes) params.set("mes", String(mes));
  if (ano) params.set("ano", String(ano));
  const qs = params.toString();
  const resposta = await chamarApi<FolhaComissao>(
    `/api/crm/comissionamento/folha/${qs ? `?${qs}` : ""}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    if (resposta.status === 404) notFound();
    if (resposta.status === 402) return { ok: false, motivo: "assinatura" };
    if (resposta.status === 403) return { ok: false, motivo: "sem_permissao" };
    return { ok: false, motivo: "indisponivel" };
  }
  return { ok: true, dados: resposta.dados };
}
