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
    return NextResponse.json({ detail: "Sessão expirada." }, { status: 401 });
  }

  const qs = new URLSearchParams();
  qs.set("incluir_detalhes", "0");
  for (const chave of ["data_inicio", "data_fim", "consultor_id"]) {
    const v = searchParams.get(chave);
    if (v) qs.set(chave, v);
  }

  const resposta = await fetch(`${urlDaApi()}/api/crm/dashboard-resumo/?${qs}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Tenant-Slug": slug,
      Accept: "application/json",
    },
    cache: "no-store",
  });

  const corpo = await resposta.text();
  return new NextResponse(corpo, {
    status: resposta.status,
    headers: {
      "Content-Type": resposta.headers.get("content-type") || "application/json",
      "Cache-Control": "no-store",
    },
  });
}
