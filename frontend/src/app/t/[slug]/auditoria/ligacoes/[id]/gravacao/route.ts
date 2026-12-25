import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;
const ID_VALIDO = /^\d+$/;

function erroAmigavel(status: number): string {
  if (status === 401) return "Sessão expirada. Faça login novamente para ouvir a gravação.";
  if (status === 403) return "Sem permissão para acessar esta gravação.";
  if (status === 404) return "Gravação não encontrada ou indisponível.";
  return "Não foi possível carregar a gravação agora.";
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

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "X-Tenant-Slug": slug,
    Accept: "*/*",
  };
  const range = request.headers.get("range");
  if (range) {
    headers["Range"] = range;
  }

  const resposta = await fetch(
    `${urlDaApi()}/api/crm/auditoria/ligacoes/${id}/gravacao/`,
    {
      headers,
      redirect: "manual",
      cache: "no-store",
    },
  );

  if (resposta.status === 301 || resposta.status === 302 || resposta.status === 307 || resposta.status === 308) {
    const location = resposta.headers.get("location") || "";
    if (location.startsWith("https://")) {
      return NextResponse.redirect(location, { status: 302 });
    }
    return NextResponse.json({ detail: "Redirecionamento de gravação inválido." }, { status: 502 });
  }

  if (!resposta.ok && resposta.status !== 206) {
    return NextResponse.json(
      { detail: erroAmigavel(resposta.status) },
      { status: resposta.status },
    );
  }

  const outHeaders = new Headers();
  const copiar = [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "content-disposition",
  ];
  for (const chave of copiar) {
    const valor = resposta.headers.get(chave);
    if (valor) outHeaders.set(chave, valor);
  }
  if (!outHeaders.has("content-type")) {
    outHeaders.set("content-type", "audio/mpeg");
  }
  outHeaders.set("cache-control", "private, no-store");

  return new NextResponse(resposta.body, {
    status: resposta.status,
    headers: outHeaders,
  });
}
