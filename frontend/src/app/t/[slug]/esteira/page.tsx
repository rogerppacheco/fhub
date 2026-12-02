import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelTempo } from "@/components/auditoria/painel-tempo";
import { BarraAcoesEsteira } from "@/components/esteira/barra-acoes";
import { ListaFilaEsteira } from "@/components/esteira/lista-fila-esteira";
import { NavegacaoAbasEsteira } from "@/components/esteira/navegacao-abas";
import { PainelChurnEsteira } from "@/components/esteira/painel-churn";
import { PainelGestaoEsteira } from "@/components/esteira/painel-gestao";
import {
  listarFilaEsteira,
  obterChurnTratamento,
  obterConfigEsteira,
  obterContadoresEsteira,
  obterGestaoAproveitamento,
  obterStatusConsultaPap,
  obterStatusNioReagendamento,
  obterTempoEsteira,
} from "@/lib/esteira";
import { abaValida, type AbaEsteira } from "@/lib/esteira-modelos";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Esteira",
};

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

function textoBusca(valor: string | string[] | undefined) {
  return Array.isArray(valor) ? (valor[0] ?? "") : (valor ?? "");
}

function numeroBusca(valor: string | string[] | undefined, padrao: number) {
  const n = Number(textoBusca(valor));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : padrao;
}

async function ConteudoFila({
  slug,
  aba,
  busca,
}: {
  slug: string;
  aba: Exclude<AbaEsteira, "gestao" | "churn" | "tempo">;
  busca: Record<string, string | string[] | undefined>;
}) {
  const status = textoBusca(busca.status);
  const q = textoBusca(busca.q);
  const data = textoBusca(busca.data);
  const periodo = textoBusca(busca.periodo);
  const tipoPendencia = textoBusca(busca.tipo_pendencia);
  const motivo = textoBusca(busca.motivo);
  const page = numeroBusca(busca.page, 1);
  const dataInicio = textoBusca(busca.data_inicio);
  const dataFim = textoBusca(busca.data_fim);
  const vendedorId = textoBusca(busca.vendedor);
  const tipoData = textoBusca(busca.tipo_data);

  const statusFiltro =
    aba === "pendentes"
      ? "pendentes"
      : aba === "agendados"
        ? "agendados"
        : aba === "instaladas"
          ? "instaladas"
          : aba === "vendas_totais"
            ? "vendas_totais"
            : undefined;

  const [contadores, fila, config, statusPap, statusNio] = await Promise.all([
    obterContadoresEsteira(slug),
    listarFilaEsteira(slug, {
      page,
      statusEsteiraId: status || undefined,
      statusFiltro,
      q: q || undefined,
      dataAgendamento: data || undefined,
      periodo: periodo || undefined,
      tipoPendencia: tipoPendencia || undefined,
      motivoPendenciaId: motivo || undefined,
      dataInicio: dataInicio || undefined,
      dataFim: dataFim || undefined,
      vendedorId: vendedorId || undefined,
      tipoData: tipoData || undefined,
    }),
    obterConfigEsteira(slug),
    obterStatusConsultaPap(slug),
    obterStatusNioReagendamento(slug),
  ]);

  if (!fila.ok) return <AvisoDeListagem motivo={fila.motivo} />;

  return (
    <>
      <BarraAcoesEsteira
        slug={slug}
        aba={aba}
        buscaInicial={q}
        config={config.ok ? config.dados : null}
        statusPap={statusPap.ok ? statusPap.dados : null}
        statusNio={statusNio.ok ? statusNio.dados : null}
      />
      <ListaFilaEsteira
        slug={slug}
        aba={aba}
        itens={fila.dados.results}
        statusTodos={contadores.ok ? contadores.dados.status_todos : []}
        statusAtual={status}
        total={fila.dados.count}
        page={page}
        datas={contadores.ok ? contadores.dados.datas : {}}
        dataAtual={data}
        periodoAtual={periodo}
        tipoPendenciaAtual={tipoPendencia}
        motivosPendentes={contadores.ok ? contadores.dados.motivos_pendentes : []}
        motivoAtual={motivo}
      />
    </>
  );
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaValida(busca.aba);

  await exigirEmpresa(slug);

  const contadores = await obterContadoresEsteira(slug);

  let corpo: ReactNode;
  if (aba === "gestao") {
    const gestao = await obterGestaoAproveitamento(slug, textoBusca(busca.mes) || undefined);
    corpo = !gestao.ok ? (
      <AvisoDeListagem motivo={gestao.motivo} />
    ) : (
      <PainelGestaoEsteira slug={slug} dados={gestao.dados} mesAtual={textoBusca(busca.mes)} />
    );
  } else if (aba === "churn") {
    const churn = await obterChurnTratamento(slug, {
      mes: textoBusca(busca.mes) || undefined,
      situacao: textoBusca(busca.situacao) || undefined,
    });
    corpo = !churn.ok ? (
      <AvisoDeListagem motivo={churn.motivo} />
    ) : (
      <PainelChurnEsteira
        slug={slug}
        dados={churn.dados}
        mesAtual={textoBusca(busca.mes)}
        situacaoAtual={textoBusca(busca.situacao)}
      />
    );
  } else if (aba === "tempo") {
    const tempo = await obterTempoEsteira(slug, textoBusca(busca.data) || undefined);
    corpo = !tempo.ok ? (
      <AvisoDeListagem motivo={tempo.motivo} />
    ) : (
      <PainelTempo slug={slug} relatorio={tempo.dados} />
    );
  } else {
    corpo = <ConteudoFila slug={slug} aba={aba} busca={busca} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Esteira</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Pedidos em aberto desta empresa: pendências, agendamentos, gestão, churn e tempo de
          tratamento.
        </p>
      </div>
      <NavegacaoAbasEsteira
        slug={slug}
        aba={aba}
        contagens={
          contadores.ok
            ? {
                todos: contadores.dados.todos,
                pendentes: contadores.dados.pendentes,
                agendados: contadores.dados.agendados,
              }
            : undefined
        }
      />
      {corpo}
    </div>
  );
}

export default function PaginaEsteira({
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
