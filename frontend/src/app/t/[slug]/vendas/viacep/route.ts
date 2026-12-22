import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;
const TIMEOUT_MS = 10_000;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  if (!SLUG_VALIDO.test(slug)) {
    return NextResponse.json({ erro: "Empresa inválida." }, { status: 400 });
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) {
    return NextResponse.json({ erro: "Sessão expirada." }, { status: 401 });
  }

  const cepLimpo = (request.nextUrl.searchParams.get("cep") ?? "").replace(/\D/g, "");
  if (cepLimpo.length !== 8) {
    return NextResponse.json({ erro: "Informe um CEP com 8 dígitos." }, { status: 400 });
  }

  const timeoutSignal = AbortSignal.timeout(TIMEOUT_MS);
  const signal =
    typeof AbortSignal.any === "function"
      ? AbortSignal.any([request.signal, timeoutSignal])
      : timeoutSignal;

  try {
    const resp = await fetch(`${urlDaApi()}/api/crm/viacep/${cepLimpo}/`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
        "X-Tenant-Slug": slug,
      },
      cache: "no-store",
      signal,
    });
    const dados = await resp.json().catch(() => null);
    return NextResponse.json(dados ?? { erro: "Não foi possível consultar o CEP." }, {
      status: resp.status,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json(
      { erro: "Serviço de CEP indisponível no momento. Preencha manualmente." },
      { status: 504, headers: { "Cache-Control": "no-store" } },
    );
  }
}
