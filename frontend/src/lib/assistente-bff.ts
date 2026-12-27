import "server-only";

import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { chamarApi } from "@/lib/api";
import { mensagemAmigavel } from "@/lib/assistente";
import { ApiIndisponivel, obterSessao } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";

type Metodo = "GET" | "POST" | "DELETE";

function slugDaRequisicao(request: Request): string {
  const url = new URL(request.url);
  return (url.searchParams.get("slug") || request.headers.get("x-tenant-slug") || "").trim();
}

export async function encaminharAssistente(
  request: Request,
  caminhoApi: string,
  metodo: Metodo,
  corpo?: unknown,
): Promise<NextResponse> {
  try {
    const sessao = await obterSessao();
    if (!sessao) {
      return NextResponse.json({ detail: mensagemAmigavel(401) }, { status: 401 });
    }
    const slug = slugDaRequisicao(request);
    const empresa = sessao.empresas.find((item) => item.slug === slug);
    if (!slug || !empresa) {
      return NextResponse.json({ detail: mensagemAmigavel(403) }, { status: 403 });
    }
    const token = (await cookies()).get(COOKIE_ACESSO)?.value;
    if (!token) {
      return NextResponse.json({ detail: mensagemAmigavel(401) }, { status: 401 });
    }

    const resposta = await chamarApi<unknown>(caminhoApi, {
      metodo,
      corpo,
      token,
      empresa: slug,
      tempoLimiteMs: 20_000,
    });

    if (resposta.status === 204) {
      return new NextResponse(null, { status: 204 });
    }
    if (!resposta.ok) {
      const status = resposta.status === 0 ? 504 : resposta.status;
      const detalheApi =
        resposta.dados && typeof resposta.dados === "object" && "detail" in resposta.dados
          ? String((resposta.dados as { detail?: unknown }).detail || "")
          : "";
      const detalheSeguro =
        status === 400 && detalheApi && detalheApi.length < 180 && !/token|bearer|traceback/i.test(detalheApi)
          ? detalheApi
          : mensagemAmigavel(status);
      return NextResponse.json({ detail: detalheSeguro }, { status });
    }
    return NextResponse.json(resposta.dados, { status: resposta.status });
  } catch (erro) {
    if (erro instanceof ApiIndisponivel) {
      return NextResponse.json({ detail: mensagemAmigavel(0) }, { status: 503 });
    }
    return NextResponse.json({ detail: mensagemAmigavel(0) }, { status: 500 });
  }
}
