import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;
const ID_VALIDO = /^\d+$/;

function erroAmigavel(status: number): string {
  if (status === 401) return "Sessão expirada. Faça login novamente para baixar o PDF.";
  if (status === 403) return "Sem permissão para acessar este PDF de fatura.";
  if (status === 404) return "PDF não disponível para esta fatura.";
  return "Não foi possível carregar o PDF da fatura agora.";
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string; id: string }> },
) {
  const { slug, id } = await context.params;
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id)) {
    return NextResponse.json({ detail: "Parâmetros inválidos." }, { status: 400 });
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.json({ detail: erroAmigavel(401) }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const stream = searchParams.get("stream");
  const sufixo = stream === "1" ? "?stream=1" : "";

  const resposta = await fetch(
    `${urlDaApi()}/api/qualidade/faturas/${id}/pdf/${sufixo}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Tenant-Slug": slug,
        Accept: "application/pdf, */*",
      },
      redirect: "manual",
      cache: "no-store",
    },
  );

  if (resposta.status === 301 || resposta.status === 302 || resposta.status === 307 || resposta.status === 308) {
    const location = resposta.headers.get("location") || "";
    if (location.startsWith("https://")) {
      return NextResponse.redirect(location, { status: 302 });
    }
    return NextResponse.json({ detail: "Redirecionamento de PDF inválido." }, { status: 502 });
  }

  if (!resposta.ok) {
    return NextResponse.json(
      { detail: erroAmigavel(resposta.status) },
      { status: resposta.status },
    );
  }

  const outHeaders = new Headers();
  outHeaders.set("content-type", resposta.headers.get("content-type") || "application/pdf");
  const disp = resposta.headers.get("content-disposition");
  if (disp) outHeaders.set("content-disposition", disp);
  const len = resposta.headers.get("content-length");
  if (len) outHeaders.set("content-length", len);
  outHeaders.set("cache-control", "private, no-store");

  return new NextResponse(resposta.body, {
    status: resposta.status,
    headers: outHeaders,
  });
}
