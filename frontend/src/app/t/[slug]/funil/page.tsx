import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import {
  ListaHistoricoPap,
  ListaMailings,
  ListaRepescagemGenerica,
  ListaTentativasFunil,
} from "@/components/funil/lista-funil";
import { NavegacaoAbasFunil } from "@/components/funil/navegacao-abas";
import {
  listarChurnFunil,
  listarMailings,
  listarPedidosHistoricoPap,
  listarRepescagemBio,
  listarTentativasFunil,
} from "@/lib/funil";
import { abaFunilValida, tipoPapDaAba } from "@/lib/funil-modelos";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Funil",
};

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaFunilValida(busca.aba);

  await exigirEmpresa(slug);

  let corpo: ReactNode;
  if (aba === "tentativas") {
    const lista = await listarTentativasFunil(slug);
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    corpo = <ListaTentativasFunil itens={lista.dados} />;
  } else if (aba === "mailing") {
    const lista = await listarMailings(slug);
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    corpo = <ListaMailings slug={slug} itens={lista.dados} />;
  } else if (aba === "churn") {
    const lista = await listarChurnFunil(slug);
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    corpo = (
      <ListaRepescagemGenerica
        slug={slug}
        aba={aba}
        titulo="Repescar Churn"
        itens={lista.dados}
      />
    );
  } else if (aba === "bio") {
    const lista = await listarRepescagemBio(slug);
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    corpo = (
      <ListaRepescagemGenerica
        slug={slug}
        aba={aba}
        titulo="Repescagem Bio"
        itens={lista.dados}
      />
    );
  } else {
    const tipo = tipoPapDaAba(aba);
    const lista = await listarPedidosHistoricoPap(slug, tipo);
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    corpo = <ListaHistoricoPap slug={slug} aba={aba} itens={lista.dados} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Funil de vendas</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Interesse, pré-venda, venda, churn, bio, mailing e tentativas WhatsApp desta empresa.
        </p>
      </div>
      <NavegacaoAbasFunil slug={slug} aba={aba} />
      {corpo}
    </div>
  );
}

export default function PaginaFunil({
  params,
  searchParams,
}: {
  params: Parametros;
  searchParams: Busca;
}) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}
