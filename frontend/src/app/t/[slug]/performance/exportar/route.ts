import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const periodo = searchParams.get("periodo") || "hoje";
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) return NextResponse.redirect(new URL("/sair", request.url));

  const resposta = await fetch(
    `${urlDaApi()}/api/crm/performance-painel/exportar/?periodo=${encodeURIComponent(periodo)}`,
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
    return NextResponse.json({ detail: "Falha ao exportar." }, { status: resposta.status });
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
        `attachment; filename="performance_${periodo}.xlsx"`,
    },
  });
}
