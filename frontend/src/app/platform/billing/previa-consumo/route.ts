import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slug = (searchParams.get("slug") || "").trim();
  if (!slug) {
    return NextResponse.json(
      { detail: "Informe o slug da empresa." },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.json(
      { detail: "Sessão expirada. Faça login novamente." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const resposta = await fetch(
      `${urlDaApi()}/api/platform/billing/tenants/${encodeURIComponent(slug)}/usage-preview/`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
        cache: "no-store",
        signal: request.signal,
      },
    );
    const dados = await resposta.json().catch(() => ({}));
    return NextResponse.json(dados, {
      status: resposta.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (erro) {
    if (erro instanceof Error && erro.name === "AbortError") {
      return new NextResponse(null, { status: 499, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json(
      { detail: "Não foi possível consultar a prévia de consumo na API." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  }
}
