import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  if (!SLUG_VALIDO.test(slug)) {
    return NextResponse.json({ detail: "Parâmetros inválidos." }, { status: 400 });
  }
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Não autenticado." }, { status: 401 });
  }

  const corpo = await request.json().catch(() => ({}));
  const resposta = await fetch(`${urlDaApi()}/api/crm/auditoria/ligacoes/twilio/iniciar/`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Tenant-Slug": slug,
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(corpo),
    cache: "no-store",
  });
  const dados = await resposta.json().catch(() => ({}));
  return NextResponse.json(dados, { status: resposta.status });
}
