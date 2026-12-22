import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { DetalheDaVenda } from "@/components/vendas/detalhe-da-venda";
import { FormularioDeVenda } from "@/components/vendas/formulario-de-venda";
import { listarFormasDePagamento, listarPlanos, listarStatus } from "@/lib/cadastros";
import { exigirEmpresa } from "@/lib/sessao";
import { listarVendedores, obterVenda } from "@/lib/vendas";

export const metadata: Metadata = {
  title: "Venda",
};

type Parametros = PageProps<"/t/[slug]/vendas/[id]">["params"];
type Busca = PageProps<"/t/[slug]/vendas/[id]">["searchParams"];

async function Conteudo({
  params,
  searchParams,
}: {
  params: Parametros;
  searchParams: Busca;
}) {
  const { slug, id } = await params;
  const busca = await searchParams;
  const numero = Number(id);
  if (!Number.isInteger(numero) || numero < 1) {
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const editar =
    (Array.isArray(busca.editar) ? busca.editar[0] : busca.editar) === "1";

  const [{ empresa }, detalhe] = await Promise.all([
    exigirEmpresa(slug),
    obterVenda(slug, numero),
  ]);
  if (!detalhe.ok) return <AvisoDeListagem motivo={detalhe.motivo} />;

  if (editar) {
    if (!empresa.acesso_liberado) return <AvisoDeListagem motivo="assinatura" />;

    const [planos, formas, status, vendedores] = await Promise.all([
      listarPlanos(slug),
      listarFormasDePagamento(slug),
      listarStatus(slug),
      listarVendedores(slug),
    ]);
    const statusItens = status.ok ? status.itens : [];
    const statusTratamento = statusItens.filter((s) =>
      (s.tipo || "").toUpperCase().includes("TRAT"),
    );
    const statusEsteira = statusItens.filter((s) =>
      (s.tipo || "").toUpperCase().includes("ESTEIRA"),
    );

    return (
      <div className="flex flex-col gap-4 pb-6">
        <div>
          <p className="text-xs text-muted-foreground">
            <Link href={`/t/${slug}/vendas`} className="hover:underline">
              Vendas
            </Link>
            <span aria-hidden="true"> / </span>
            <Link href={`/t/${slug}/vendas/${numero}`} className="hover:underline">
              #{numero}
            </Link>
            <span aria-hidden="true"> / </span>
            Editar
          </p>
          <h1 className="mt-0.5 text-xl font-semibold tracking-tight">Editar venda #{numero}</h1>
        </div>
        <FormularioDeVenda
          slug={slug}
          planos={planos.ok ? planos.itens : []}
          formas={formas.ok ? formas.itens : []}
          statusTratamento={statusTratamento}
          statusEsteira={statusEsteira}
          vendedores={vendedores.ok ? vendedores.itens : []}
          venda={detalhe.item}
          podeGestao
        />
      </div>
    );
  }

  return (
    <DetalheDaVenda
      slug={slug}
      venda={detalhe.item}
      podeEditar={Boolean(empresa.acesso_liberado)}
    />
  );
}

export default function PaginaDaVenda({
  params,
  searchParams,
}: PageProps<"/t/[slug]/vendas/[id]">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}
