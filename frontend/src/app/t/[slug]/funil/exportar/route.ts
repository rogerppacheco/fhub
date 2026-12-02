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
  if (!token) return NextResponse.redirect(new URL("/sair", request.url));

  const qs = new URLSearchParams();
  const tipoVenda = searchParams.get("tipo_venda");
  if (tipoVenda) qs.set("tipo_venda", tipoVenda);
  const caminho = `/api/crm/funil-venda-wpp/historico-pap/exportar/${qs.toString() ? `?${qs}` : ""}`;

  const resposta = await fetch(`${urlDaApi()}${caminho}`, {
    headers: {
      Authorization: `Bearer ${token}`,
      "X-Tenant-Slug": slug,
      Accept: "*/*",
    },
    cache: "no-store",
  });

  if (!resposta.ok) {
    // Alguns backends devolvem JSON base64
    const dados = await resposta.json().catch(() => null);
    if (dados?.arquivo_base64) {
      const bin = Buffer.from(dados.arquivo_base64, "base64");
      return new NextResponse(bin, {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${dados.nome_arquivo || "funil.xlsx"}"`,
        },
      });
    }
    return NextResponse.json({ detail: "Falha ao exportar." }, { status: resposta.status });
  }

  const tipo = resposta.headers.get("content-type") || "";
  if (tipo.includes("application/json")) {
    const dados = await resposta.json();
    if (dados?.arquivo_base64) {
      const bin = Buffer.from(dados.arquivo_base64, "base64");
      return new NextResponse(bin, {
        status: 200,
        headers: {
          "Content-Type":
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="${dados.nome_arquivo || "funil.xlsx"}"`,
        },
      });
    }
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
        'attachment; filename="funil.xlsx"',
    },
  });
}
