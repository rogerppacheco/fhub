import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { searchParams } = new URL(request.url);
  const ano = searchParams.get("ano");
  const mes = searchParams.get("mes");
  if (!ano || !mes) {
    return NextResponse.json({ erro: "Informe ano e mes." }, { status: 400 });
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/sair", request.url));
  }

  const resposta = await fetch(
    `${urlDaApi()}/api/crm/comissionamento/historico-detalhe/?ano=${encodeURIComponent(ano)}&mes=${encodeURIComponent(mes)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Tenant-Slug": slug,
        Accept: "application/json",
      },
      cache: "no-store",
    },
  );

  if (!resposta.ok) {
    return NextResponse.json(
      { erro: "Falha ao carregar detalhe do histórico." },
      { status: resposta.status },
    );
  }

  const dados = await resposta.json();
  return NextResponse.json(dados);
}
