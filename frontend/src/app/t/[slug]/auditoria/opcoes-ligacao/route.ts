import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Não autenticado." }, { status: 401 });
  }

  const resposta = await fetch(`${urlDaApi()}/api/crm/auditoria/ligacoes/opcoes/`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Tenant-Slug": slug,
      Accept: "application/json",
    },
    cache: "no-store",
  });
  const dados = await resposta.json().catch(() => ({}));
  return NextResponse.json(dados, { status: resposta.status });
}
