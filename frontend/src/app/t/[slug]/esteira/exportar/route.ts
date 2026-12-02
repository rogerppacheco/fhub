import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

const PERMITIDOS = new Set([
  "exportar-agendamentos",
  "exportar-agendados-pendentes",
]);

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get("tipo") || "";
  if (!PERMITIDOS.has(tipo)) {
    return NextResponse.json({ detail: "Exportação inválida." }, { status: 400 });
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/sair", request.url));
  }

  const caminho = `/api/crm/esteira/${tipo}/`;
  const resposta = await fetch(`${urlDaApi()}${caminho}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Tenant-Slug": slug,
      Accept: "*/*",
    },
    cache: "no-store",
  });

  if (!resposta.ok) {
    return NextResponse.json(
      { detail: "Falha ao exportar." },
      { status: resposta.status },
    );
  }

  const blob = await resposta.arrayBuffer();
  const contentType =
    resposta.headers.get("content-type") ||
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const disposition =
    resposta.headers.get("content-disposition") ||
    `attachment; filename="${tipo}.xlsx"`;

  return new NextResponse(blob, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": disposition,
    },
  });
}
