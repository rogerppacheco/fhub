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
import { CASCA_OPERACAO } from "@/lib/classes-operacao";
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
    <div className={CASCA_OPERACAO}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">Funil</h1>
          <NavegacaoAbasFunil slug={slug} aba={aba} />
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{corpo}</div>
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
