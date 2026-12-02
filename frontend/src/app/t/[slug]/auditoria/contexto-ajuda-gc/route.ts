import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const vendaId = new URL(request.url).searchParams.get("venda_id") || "";
  if (!vendaId) {
    return NextResponse.json({ detail: "venda_id obrigatório." }, { status: 400 });
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.json({ detail: "Não autenticado." }, { status: 401 });
  }

  const params = new URLSearchParams({
    origem: "auditoria",
    venda_id: vendaId,
  });
  const resposta = await fetch(`${urlDaApi()}/api/crm/pedido-ajuda-gc/contexto/?${params}`, {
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
