import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { BarraAcoesFolha } from "@/components/comissao/barra-acoes";
import { FiltroPeriodoComissao } from "@/components/comissao/filtro-periodo";
import { ListaAdiantamentosEsteira } from "@/components/comissao/lista-adiantamentos";
import { ListaHistoricoPagamentos } from "@/components/comissao/lista-historico";
import { NavegacaoAbasComissao } from "@/components/comissao/navegacao-abas";
import {
  obterAdiantamentosEsteira,
  obterFolhaComissao,
  obterHistoricoPagamentos,
  obterStatusFechamentoMes,
} from "@/lib/comissao";
import { abaComissaoValida } from "@/lib/comissao-modelos";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = { title: "Comissão" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

function numeroOu(valor: unknown, padrao: number) {
  const cru = Array.isArray(valor) ? valor[0] : valor;
  const n = Number(cru);
  return Number.isFinite(n) && n > 0 ? n : padrao;
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const agora = new Date();
  const mes = Math.min(12, Math.max(1, numeroOu(busca.mes, agora.getMonth() + 1)));
  const ano = numeroOu(busca.ano, agora.getFullYear());
  const aba = abaComissaoValida(busca.aba);

  await exigirEmpresa(slug);

  let corpo: ReactNode;
  if (aba === "adiantamentos") {
    const lista = await obterAdiantamentosEsteira(slug, { mes, ano });
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    corpo = <ListaAdiantamentosEsteira dados={lista.dados} />;
  } else if (aba === "historico") {
    const lista = await obterHistoricoPagamentos(slug, { mes, ano });
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    corpo = (
      <ListaHistoricoPagamentos
        slug={slug}
        itens={lista.dados.historico_pagamentos || []}
      />
    );
  } else {
    const folha = await obterFolhaComissao(slug, { mes, ano });
    if (!folha.ok) return <AvisoDeListagem motivo={folha.motivo} />;
    if (folha.dados.erro) {
      corpo = (
        <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-6 text-sm text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-100">
          {folha.dados.erro}
          {folha.dados.retry_after_seconds
            ? ` Tente novamente em ~${folha.dados.retry_after_seconds}s.`
            : ""}
        </p>
      );
    } else {
      const vendedores =
        folha.dados.vendedores || folha.dados.resultados || folha.dados.results || [];
      const statusFechamento = await obterStatusFechamentoMes(slug, { mes, ano });
      corpo = (
        <BarraAcoesFolha
          slug={slug}
          mes={mes}
          ano={ano}
          vendedores={vendedores}
          periodo={folha.dados.periodo}
          statusFechamento={statusFechamento}
        />
      );
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Comissão</h1>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Folha, adiantamentos da esteira e histórico de pagamentos desta empresa.
          </p>
        </div>
        <FiltroPeriodoComissao slug={slug} aba={aba} mes={mes} ano={ano} />
      </div>
      <NavegacaoAbasComissao slug={slug} aba={aba} mes={mes} ano={ano} />
      {corpo}
    </div>
  );
}

export default function PaginaComissao({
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
