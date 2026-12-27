import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { mensagemDownload } from "@/lib/assistente";
import { obterSessao } from "@/lib/sessao";
import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

function slugDaRequisicao(request: Request): string {
  const url = new URL(request.url);
  return (url.searchParams.get("slug") || request.headers.get("x-tenant-slug") || "").trim();
}

export async function GET(request: Request, contexto: { params: Promise<{ id: string }> }) {
  const sessao = await obterSessao();
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!sessao || !token) {
    return NextResponse.json({ detail: mensagemDownload(401) }, { status: 401 });
  }
  const slug = slugDaRequisicao(request);
  const empresa = sessao.empresas.find((item) => item.slug === slug);
  if (!slug || !empresa) {
    return NextResponse.json({ detail: mensagemDownload(403) }, { status: 403 });
  }
  const { id } = await contexto.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ detail: mensagemDownload(404) }, { status: 404 });
  }

  let upstream: Response;
  try {
    upstream = await fetch(`${urlDaApi()}/api/crm/assistente/apoia/${id}/download/`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "X-Tenant-Slug": slug,
      },
      cache: "no-store",
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    return NextResponse.json({ detail: mensagemDownload(0) }, { status: 504 });
  }

  if (!upstream.ok || !upstream.body) {
    const status = upstream.status || 502;
    return NextResponse.json({ detail: mensagemDownload(status) }, { status });
  }

  const headers = new Headers();
  const disposicao = upstream.headers.get("content-disposition");
  const tipo = upstream.headers.get("content-type");
  if (disposicao) headers.set("Content-Disposition", disposicao);
  headers.set("Content-Type", tipo || "application/octet-stream");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", "private, no-store");
  return new NextResponse(upstream.body, { status: 200, headers });
}
