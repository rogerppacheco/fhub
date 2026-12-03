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
  if (!token) return NextResponse.redirect(new URL("/sair", request.url));

  const qs = new URLSearchParams();
  for (const chave of ["data_inicio", "data_fim", "inicio", "fim"]) {
    const v = searchParams.get(chave);
    if (v) qs.set(chave, v);
  }

  const resposta = await fetch(
    `${urlDaApi()}/api/presenca/relatorio-financeiro/excel/${qs.toString() ? `?${qs}` : ""}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Tenant-Slug": slug,
        Accept: "*/*",
      },
      cache: "no-store",
    },
  );
  if (!resposta.ok) {
    return NextResponse.json(
      { detail: "Falha ao exportar relatório financeiro." },
      { status: resposta.status },
    );
  }
  const blob = await resposta.arrayBuffer();
  return new NextResponse(blob, {
    status: 200,
    headers: {
      "Content-Type":
        resposta.headers.get("content-type") ||
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        resposta.headers.get("content-disposition") ||
        'attachment; filename="relatorio_financeiro.xlsx"',
    },
  });
}
