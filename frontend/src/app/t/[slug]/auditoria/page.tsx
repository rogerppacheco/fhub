import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { BarraAcoesAuditoria } from "@/components/auditoria/barra-acoes";
import { ListaFilaAuditoria } from "@/components/auditoria/lista-fila-auditoria";
import { NavegacaoAbasAuditoria } from "@/components/auditoria/navegacao-abas";
import { PainelInclusao } from "@/components/auditoria/painel-inclusao";
import { PainelLigacoes } from "@/components/auditoria/painel-ligacoes";
import { PainelResumo } from "@/components/auditoria/painel-resumo";
import { PainelTempo } from "@/components/auditoria/painel-tempo";
import {
  listarFilaAuditoria,
  listarHistoricoLigacoes,
  listarInclusoes,
  obterRelatorioTempo,
  obterResumoAuditoria,
} from "@/lib/auditoria";
import { abaValida, type AbaAuditoria } from "@/lib/auditoria-modelos";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Auditoria",
};

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

function textoBusca(valor: string | string[] | undefined) {
  return Array.isArray(valor) ? (valor[0] ?? "") : (valor ?? "");
}

async function ConteudoAba({
  slug,
  aba,
  status,
  q,
  periodo,
  dataInicio,
  dataFim,
}: {
  slug: string;
  aba: AbaAuditoria;
  status: string;
  q: string;
  periodo: string;
  dataInicio: string;
  dataFim: string;
}): Promise<ReactNode> {
  if (aba === "lista") {
    const lista = await listarFilaAuditoria(slug, {
      statusTratamentoId: status || undefined,
      dataInicio: dataInicio || undefined,
      dataFim: dataFim || undefined,
    });
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    return (
      <ListaFilaAuditoria
        slug={slug}
        itens={lista.dados.results}
        contagem={lista.dados.contagem_status}
        statusAtual={status}
        total={lista.dados.count}
        periodoAtual={periodo}
      />
    );
  }

  if (aba === "inclusao") {
    const lista = await listarInclusoes(slug);
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    return <PainelInclusao itens={lista.dados.results} />;
  }

  if (aba === "resumo") {
    const resumo = await obterResumoAuditoria(slug);
    if (!resumo.ok) return <AvisoDeListagem motivo={resumo.motivo} />;
    return <PainelResumo resumo={resumo.dados} />;
  }

  if (aba === "tempo") {
    const relatorio = await obterRelatorioTempo(slug, { modulo: "AUDITORIA" });
    if (!relatorio.ok) return <AvisoDeListagem motivo={relatorio.motivo} />;
    return <PainelTempo slug={slug} relatorio={relatorio.dados} />;
  }

  const historico = await listarHistoricoLigacoes(slug, { q });
  if (!historico.ok) return <AvisoDeListagem motivo={historico.motivo} />;
  return <PainelLigacoes slug={slug} historico={historico.dados} buscaInicial={q} />;
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaValida(busca.aba);
  const status = textoBusca(busca.status);
  const q = textoBusca(busca.q);
  const periodo = textoBusca(busca.periodo);
  const dataInicio = textoBusca(busca.data_inicio);
  const dataFim = textoBusca(busca.data_fim);

  await exigirEmpresa(slug);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Auditoria</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Fila de tratamento, inclusão, resumo, tempo e histórico de ligações desta empresa.
        </p>
      </div>
      <NavegacaoAbasAuditoria slug={slug} aba={aba} />
      <BarraAcoesAuditoria slug={slug} aba={aba} statusAtual={status} />
      <ConteudoAba
        slug={slug}
        aba={aba}
        status={status}
        q={q}
        periodo={periodo}
        dataInicio={dataInicio}
        dataFim={dataFim}
      />
    </div>
  );
}

export default function PaginaAuditoria({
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
