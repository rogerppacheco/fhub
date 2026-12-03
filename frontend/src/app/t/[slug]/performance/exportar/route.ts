import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

const MAPA: Record<string, string> = {
  hoje: "HOJE",
  semana: "SEMANAL",
  semanal: "SEMANAL",
  mes: "MENSAL",
  mensal: "MENSAL",
  gestao: "GESTAO",
  HOJE: "HOJE",
  SEMANAL: "SEMANAL",
  MENSAL: "MENSAL",
  GESTAO: "GESTAO",
};

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const periodoRaw = searchParams.get("periodo") || "HOJE";
  const periodo = MAPA[periodoRaw] || MAPA[periodoRaw.toLowerCase()] || "HOJE";
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) return NextResponse.redirect(new URL("/sair", request.url));

  const qs = new URLSearchParams({ periodo });
  for (const chave of [
    "canal",
    "cluster",
    "supervisor",
    "vendedor_ativo",
    "mes_referencia",
    "semana_segunda",
    "gestao_visao",
    "gestao_tipo",
    "gestao_meses",
    "gestao_ref_offset",
    "gestao_modo_comp",
    "gestao_comp_mes",
  ]) {
    const v = searchParams.get(chave);
    if (v) qs.set(chave, v);
  }

  const resposta = await fetch(
    `${urlDaApi()}/api/crm/performance-painel/exportar/?${qs.toString()}`,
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
        `attachment; filename="performance_${periodo.toLowerCase()}.xlsx"`,
    },
  });
}
