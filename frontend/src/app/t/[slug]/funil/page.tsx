import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import {
  ListaHistoricoPap,
  ListaMailings,
  ListaTentativasFunil,
} from "@/components/funil/lista-funil";
import { NavegacaoAbasFunil } from "@/components/funil/navegacao-abas";
import { listarMailings, listarPedidosHistoricoPap, listarTentativasFunil } from "@/lib/funil";
import { abaFunilValida } from "@/lib/funil-modelos";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Funil",
};

type Parametros = PageProps<"/t/[slug]/funil">["params"];
type Busca = PageProps<"/t/[slug]/funil">["searchParams"];

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaFunilValida(busca.aba);

  await exigirEmpresa(slug);

  let corpo;
  if (aba === "tentativas") {
    const lista = await listarTentativasFunil(slug);
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    corpo = <ListaTentativasFunil itens={lista.dados} />;
  } else if (aba === "mailings") {
    const lista = await listarMailings(slug);
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    corpo = <ListaMailings itens={lista.dados} />;
  } else {
    const lista = await listarPedidosHistoricoPap(slug);
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    corpo = <ListaHistoricoPap itens={lista.dados} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Funil de vendas</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Histórico PAP, tentativas WhatsApp e mailings desta empresa.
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
}: PageProps<"/t/[slug]/funil">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}
