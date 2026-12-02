import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

const TIPOS: Record<string, string> = {
  pdf: "/api/crm/comissionamento/exportar-folha-extrato-pdf/",
  "excel-resumo": "/api/crm/comissionamento/exportar-resumo-excel/",
  "excel-extrato": "/api/crm/comissionamento/exportar-extrato-excel/",
};

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get("tipo") || "";
  const caminho = TIPOS[tipo];
  if (!caminho) {
    return NextResponse.json({ detail: "Exportação inválida." }, { status: 400 });
  }

  const ano = searchParams.get("ano");
  const mes = searchParams.get("mes");
  if (!ano || !mes) {
    return NextResponse.json({ detail: "Informe ano e mes." }, { status: 400 });
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/sair", request.url));
  }

  const ids = (searchParams.get("vendedores_ids") || "")
    .split(",")
    .map((x) => Number(x.trim()))
    .filter((n) => Number.isFinite(n) && n > 0);

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "X-Tenant-Slug": slug,
    Accept: "*/*",
    "Content-Type": "application/json",
  };

  const corpo: Record<string, unknown> = {
    ano: Number(ano),
    mes: Number(mes),
  };
  if (ids.length) {
    corpo.vendedores_ids = ids;
    corpo.vendedor_id = ids[0];
  }

  const resposta = await fetch(`${urlDaApi()}${caminho}`, {
    method: "POST",
    headers,
    body: JSON.stringify(corpo),
    cache: "no-store",
  });
  if (!resposta.ok) {
    return NextResponse.json({ detail: "Falha ao exportar." }, { status: resposta.status });
  }

  const blob = await resposta.arrayBuffer();
  const contentType =
    resposta.headers.get("content-type") ||
    (tipo === "pdf"
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  const disposition =
    resposta.headers.get("content-disposition") ||
    `attachment; filename="comissao_${tipo}_${mes}_${ano}"`;

  return new NextResponse(blob, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": disposition,
    },
  });
}
