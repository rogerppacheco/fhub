import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

const PARAMETROS_EXCEL = [
  "search",
  "status",
  "data_inicio",
  "data_fim",
  "periodo_agendamento",
  "tipo_pendencia",
  "motivo_pendencia",
  "data_agendamento_dia",
  "status_agendamento",
  "status_esteira_id",
  "vendedor_id",
] as const;

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const tipo = searchParams.get("tipo") || "";
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/sair", request.url));
  }

  let caminho = "";
  if (tipo === "agendados_pendentes") {
    caminho = "/api/crm/esteira/exportar-agendados-pendentes/";
  } else if (tipo === "agendamentos") {
    const data = searchParams.get("data") || "";
    const qs = data ? `?data=${encodeURIComponent(data)}` : "";
    caminho = `/api/crm/esteira/exportar-agendamentos/${qs}`;
  } else if (tipo === "pend_indevidas") {
    const di = searchParams.get("data_inicio") || "";
    const df = searchParams.get("data_fim") || "";
    const qs = new URLSearchParams();
    if (di) qs.set("data_inicio", di);
    if (df) qs.set("data_fim", df);
    const q = qs.toString();
    caminho = `/api/crm/pendencia-indevida/relatorio/${q ? `?${q}` : ""}`;
  } else if (tipo === "excel") {
    const qs = new URLSearchParams();
    const flow = searchParams.get("flow") || "esteira";
    qs.set("flow", flow);
    for (const chave of PARAMETROS_EXCEL) {
      const v = searchParams.get(chave);
      if (v) qs.set(chave, v);
    }
    caminho = `/api/crm/vendas/exportar-excel/?${qs}`;
  } else {
    return NextResponse.json({ detail: "Exportação inválida." }, { status: 400 });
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
    `attachment; filename="esteira_${tipo}.xlsx"`;

  return new NextResponse(blob, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": disposition,
    },
  });
}
