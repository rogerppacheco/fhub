import { NextResponse } from "next/server";

import { urlDaApi } from "@/lib/tokens";

function cabecalhos(): HeadersInit {
  return {
    "X-Robots-Tag": "noindex, nofollow",
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store",
  };
}

export async function POST(request: Request, contexto: { params: Promise<{ token: string }> }) {
  const { token } = await contexto.params;
  if (!token || token.length > 128) {
    return NextResponse.json({ detail: "Link não encontrado." }, { status: 404, headers: cabecalhos() });
  }
  const corpo = await request.json().catch(() => ({}));
  try {
    const upstream = await fetch(
      `${urlDaApi()}/api/crm/publico/confirmacao/${encodeURIComponent(token)}/responder/`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(corpo),
        cache: "no-store",
        signal: AbortSignal.timeout(15_000),
      },
    );
    const dados = await upstream.json().catch(() => ({ detail: "Não foi possível registrar a resposta." }));
    return NextResponse.json(dados, { status: upstream.status, headers: cabecalhos() });
  } catch {
    return NextResponse.json(
      { detail: "Não foi possível registrar a resposta." },
      { status: 504, headers: cabecalhos() },
    );
  }
}
