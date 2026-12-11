import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { ListaDeVendas } from "@/components/vendas/lista-de-vendas";
import { PainelDashboardVendas } from "@/components/vendas/painel-dashboard-vendas";
import { exigirEmpresa } from "@/lib/sessao";
import { listarVendas, obterDashboardResumo } from "@/lib/vendas";
import { abaVendasValida, viewDaAba, type PillEsteira } from "@/lib/vendas-modelos";

export const metadata: Metadata = {
  title: "Vendas",
};

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

const CASCA =
  "flex h-[calc(100dvh-var(--topbar-height)-2rem)] flex-col gap-3 overflow-hidden max-lg:h-[calc(100dvh-var(--topbar-height)-5.25rem)]";

function texto(valor: string | string[] | undefined) {
  return Array.isArray(valor) ? (valor[0] ?? "") : (valor ?? "");
}

async function Conteudo({
  params,
  searchParams,
}: {
  params: Parametros;
  searchParams: Busca;
}): Promise<ReactNode> {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaVendasValida(busca.aba);
  const status = texto(busca.status) as PillEsteira | string;
  const search = texto(busca.search);
  const dataInicio = texto(busca.data_inicio);
  const dataFim = texto(busca.data_fim);

  const { empresa } = await exigirEmpresa(slug);
  const podeGestao = Boolean(empresa.acesso_liberado);

  if (aba === "dashboard") {
    const dash = await obterDashboardResumo(slug, {
      dataInicio: dataInicio || undefined,
      dataFim: dataFim || undefined,
    });
    return (
      <div className={CASCA}>
        <ListaDeVendas
          slug={slug}
          itens={[]}
          podeCriar={podeGestao}
          abaAtual="dashboard"
          statusAtual=""
          podeExportar={podeGestao}
          podeMei={podeGestao}
        >
          {dash.ok ? (
            <PainelDashboardVendas resumo={dash.item} />
          ) : (
            <AvisoDeListagem motivo={dash.motivo} />
          )}
        </ListaDeVendas>
      </div>
    );
  }

  const lista = await listarVendas(slug, {
    view: viewDaAba(aba),
    search: search || undefined,
    dataInicio: dataInicio || undefined,
    dataFim: dataFim || undefined,
    status: status || undefined,
  });
  if (!lista.ok) {
    return (
      <div className="flex flex-col gap-3">
        <h1 className="flex h-control-compact items-center text-lg font-semibold tracking-tight">
          Vendas
        </h1>
        <AvisoDeListagem motivo={lista.motivo} />
      </div>
    );
  }

  return (
    <div className={CASCA}>
      <ListaDeVendas
        slug={slug}
        itens={lista.itens}
        podeCriar={podeGestao}
        abaAtual={aba}
        statusAtual={status}
        buscaAtual={search}
        dataInicio={dataInicio}
        dataFim={dataFim}
        podeExportar={podeGestao}
        podeMei={podeGestao}
      />
    </div>
  );
}

export default function PaginaDeVendas({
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
