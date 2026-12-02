import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

const TIPOS = new Set(["lista-excel", "sem-slot", "ajuda-gc"]);

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get("tipo") || "";
  if (!TIPOS.has(tipo)) {
    return NextResponse.json({ detail: "Exportação inválida." }, { status: 400 });
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/sair", request.url));
  }

  let caminho = "";
  if (tipo === "lista-excel") {
    const qs = new URLSearchParams();
    for (const chave of ["status_tratamento_id", "search", "data_inicio", "data_fim"]) {
      const v = searchParams.get(chave);
      if (v) qs.set(chave, v);
    }
    const q = qs.toString();
    caminho = `/api/crm/vendas/exportar-auditoria-excel/${q ? `?${q}` : ""}`;
  } else if (tipo === "ajuda-gc") {
    const di = searchParams.get("data_inicio") || "";
    const df = searchParams.get("data_fim") || "";
    const origem = searchParams.get("origem") || "auditoria";
    const qs = new URLSearchParams({ origem });
    if (di) qs.set("data_inicio", di);
    if (df) qs.set("data_fim", df);
    caminho = `/api/crm/pedido-ajuda-gc/exportar/?${qs}`;
  } else {
    const di = searchParams.get("data_inicio") || "";
    const df = searchParams.get("data_fim") || "";
    if (!di || !df) {
      return NextResponse.json({ detail: "Informe data_inicio e data_fim." }, { status: 400 });
    }
    caminho = `/api/crm/auditoria/sem-slot/relatorio/?data_inicio=${encodeURIComponent(di)}&data_fim=${encodeURIComponent(df)}`;
  }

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
    resposta.headers.get("content-disposition") ||
    `attachment; filename="auditoria_${tipo}.xlsx"`;

  return new NextResponse(blob, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": disposition,
    },
  });
}
