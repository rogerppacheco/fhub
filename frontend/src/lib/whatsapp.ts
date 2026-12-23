import "server-only";

import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";

import { chamarApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";
import type {
  ConversaDetalhe,
  FilaInbox,
  ListagemConversas,
  MotivoDaFalha,
} from "./whatsapp-modelos";

export type ResultadoLista =
  | { ok: true; dados: ListagemConversas }
  | { ok: false; motivo: MotivoDaFalha };

export type ResultadoDetalhe =
  | { ok: true; conversa: ConversaDetalhe }
  | { ok: false; motivo: MotivoDaFalha };

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

function motivoDaResposta(status: number): MotivoDaFalha | "sair" | "nao_encontrado" {
  if (status === 401) return "sair";
  if (status === 404) return "nao_encontrado";
  if (status === 402) return "assinatura";
  if (status === 403) return "sem_permissao";
  return "indisponivel";
}

export async function listarConversas(
  slug: string,
  {
    fila = "todas",
    q = "",
    limit = 25,
    offset = 0,
  }: { fila?: FilaInbox | string; q?: string; limit?: number; offset?: number } = {},
): Promise<ResultadoLista> {
  const token = await tokenOuSair();
  const params = new URLSearchParams({
    fila,
    limit: String(limit),
  });
  if (offset > 0) params.set("offset", String(offset));
  if (q.trim()) params.set("q", q.trim());

  const resposta = await chamarApi<ListagemConversas>(
    `/api/crm/atendimento-whatsapp/conversas/?${params}`,
    { token, empresa: slug },
  );

  if (!resposta.ok) {
    const motivo = motivoDaResposta(resposta.status);
    if (motivo === "sair") redirect("/sair");
    if (motivo === "nao_encontrado") notFound();
    return { ok: false, motivo };
  }
  return { ok: true, dados: resposta.dados };
}

export async function obterConversa(
  slug: string,
  telefone: string,
): Promise<ResultadoDetalhe> {
  const token = await tokenOuSair();
  const tel = telefone.replace(/\D/g, "");
  if (tel.length < 8) notFound();

  const resposta = await chamarApi<ConversaDetalhe>(
    `/api/crm/atendimento-whatsapp/conversas/${encodeURIComponent(tel)}/`,
    { token, empresa: slug },
  );

  if (!resposta.ok) {
    const motivo = motivoDaResposta(resposta.status);
    if (motivo === "sair") redirect("/sair");
    if (motivo === "nao_encontrado") notFound();
    return { ok: false, motivo };
  }
  return { ok: true, conversa: resposta.dados };
}
