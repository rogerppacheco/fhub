import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

const TIPOS: Record<string, { caminho: string; arquivo: string }> = {
  faixas: {
    caminho: "/api/crm/regras-comissao-faixa/exportar/?formato=xlsx",
    arquivo: "regras_faixas.xlsx",
  },
  vendedores: {
    caminho: "/api/crm/config-comissao-vendedor/exportar/?formato=xlsx",
    arquivo: "regras_vendedores.xlsx",
  },
};

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const tipo = new URL(request.url).searchParams.get("tipo") || "";
  const conf = TIPOS[tipo];
  if (!conf) {
    return NextResponse.json({ detail: "Exportação inválida." }, { status: 400 });
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/sair", request.url));
  }

  const resposta = await fetch(`${urlDaApi()}${conf.caminho}`, {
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
  return new NextResponse(blob, {
    status: 200,
    headers: {
      "Content-Type":
        resposta.headers.get("content-type") ||
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        resposta.headers.get("content-disposition") || `attachment; filename="${conf.arquivo}"`,
    },
  });
}
