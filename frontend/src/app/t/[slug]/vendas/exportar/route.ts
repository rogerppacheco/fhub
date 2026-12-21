import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/sair", request.url));
  }

  const qs = new URLSearchParams();
  for (const chave of [
    "view",
    "search",
    "data_inicio",
    "data_fim",
    "periodo",
    "status",
    "consultor_id",
    "base_completa",
  ]) {
    const v = searchParams.get(chave);
    if (v) qs.set(chave, v);
  }
  const q = qs.toString();
  const caminho = `/api/crm/vendas/exportar-excel/${q ? `?${q}` : ""}`;

  const resposta = await fetch(`${urlDaApi()}${caminho}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Tenant-Slug": slug,
      Accept: "*/*",
    },
    cache: "no-store",
  });

  if (!resposta.ok) {
    return NextResponse.json({ detail: "Falha ao exportar." }, { status: resposta.status });
  }

  const blob = await resposta.arrayBuffer();
  const contentType =
    resposta.headers.get("content-type") ||
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const disposition =
    resposta.headers.get("content-disposition") || `attachment; filename="vendas.xlsx"`;

  return new NextResponse(blob, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": disposition,
    },
  });
}
