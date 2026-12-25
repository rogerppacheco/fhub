import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const mes = searchParams.get("mes");
  if (!mes) {
    return NextResponse.json({ detail: "Informe mes (YYYY-MM)." }, { status: 400 });
  }
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) return NextResponse.redirect(new URL("/sair", request.url));

  const qs = new URLSearchParams({ mes });
  const chavesPermitidas = [
    "lente",
    "indicador",
    "fila",
    "vendedor",
    "nm_seg",
    "status_tratamento_id",
    "q",
    "status",
    "elegivel",
    "orfao",
    "status_fatura1",
    "conferencia_fpd",
    "faixa_atraso",
    "faturas_pagas",
    "promessa",
  ] as const;
  for (const chave of chavesPermitidas) {
    const valor = searchParams.get(chave);
    if (valor) qs.set(chave, valor);
  }

  const resposta = await fetch(`${urlDaApi()}/api/qualidade/exportar/?${qs}`, {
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
        resposta.headers.get("content-disposition") ||
        `attachment; filename="qualidade_${mes}.xlsx"`,
    },
  });
}
