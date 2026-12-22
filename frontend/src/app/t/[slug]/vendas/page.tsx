import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { ListaDeVendas } from "@/components/vendas/lista-de-vendas";
import { PainelDashboardVendas } from "@/components/vendas/painel-dashboard-vendas";
import { exigirEmpresa } from "@/lib/sessao";
import { listarVendas, obterDashboardResumo, TAMANHO_PAGINA_VENDAS } from "@/lib/vendas";
import {
  abaVendasValida,
  periodoMesAtualSP,
  viewDaAba,
  type PillEsteira,
} from "@/lib/vendas-modelos";

export const metadata: Metadata = {
  title: "Vendas",
};

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

const CASCA =
  "flex h-[calc(100dvh-var(--topbar-height)-1.5rem)] flex-col gap-2 overflow-hidden max-lg:h-[calc(100dvh-var(--topbar-height)-4.75rem)]";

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

  const { sessao, empresa } = await exigirEmpresa(slug);
  const podeVerEquipe = Boolean(
    sessao.usuario.global ||
      (sessao.usuario.pode_ver_equipe !== undefined
        ? sessao.usuario.pode_ver_equipe
        : sessao.usuario.administra_empresa),
  );
  const podeGestao = Boolean(empresa.acesso_liberado);

  const aba = abaVendasValida(busca.aba, podeVerEquipe);
  const status = texto(busca.status) as PillEsteira | string;
  const search = texto(busca.search);
  const periodoParam = texto(busca.periodo).trim().toLowerCase();
  const periodoTodos = periodoParam === "todos";
  const pageRaw = Number(texto(busca.page) || "1");
  const pagina = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;

  const mesPadrao = periodoMesAtualSP();
  const rawDi = texto(busca.data_inicio);
  const rawDf = texto(busca.data_fim);
  const temBusca = search.trim().length >= 2;

  // Padrão do mês atual (America/Sao_Paulo), exceto se usuário clicou em "Limpar período" (periodo=todos)
  // ou realizou busca textual global (2+ caracteres).
  const dataInicioEfetiva = periodoTodos
    ? ""
    : rawDi || (rawDf || temBusca ? "" : mesPadrao.dataInicio);
  const dataFimEfetiva = periodoTodos
    ? ""
    : rawDf || (rawDi || temBusca ? "" : mesPadrao.dataFim);

  if (aba === "dashboard") {
    const dashDi = rawDi || mesPadrao.dataInicio;
    const dashDf = rawDf || mesPadrao.dataFim;
    const dash = await obterDashboardResumo(slug, {
      dataInicio: dashDi,
      dataFim: dashDf,
    });
    return (
      <div className={CASCA}>
        <ListaDeVendas
          slug={slug}
          itens={[]}
          podeVerEquipe={podeVerEquipe}
          podeCriar={podeGestao}
          abaAtual="dashboard"
          statusAtual=""
          podeExportar={podeGestao}
          podeMei={podeGestao}
        >
          {dash.ok ? (
            <PainelDashboardVendas
              slug={slug}
              resumoInicial={dash.item}
              dataInicioInicial={dashDi}
              dataFimInicial={dashDf}
            />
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
    dataInicio: dataInicioEfetiva || undefined,
    dataFim: dataFimEfetiva || undefined,
    periodo: periodoTodos ? "todos" : undefined,
    status: status || undefined,
    pagina,
    tamanhoPagina: TAMANHO_PAGINA_VENDAS,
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
        total={lista.total}
        pagina={lista.pagina}
        tamanhoPagina={lista.tamanhoPagina}
        temAnterior={lista.temAnterior}
        temProxima={lista.temProxima}
        contagensStatus={lista.contagensStatus}
        podeVerEquipe={podeVerEquipe}
        podeCriar={podeGestao}
        abaAtual={aba}
        statusAtual={status}
        buscaAtual={search}
        dataInicio={dataInicioEfetiva}
        dataFim={dataFimEfetiva}
        periodoTodos={periodoTodos}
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
