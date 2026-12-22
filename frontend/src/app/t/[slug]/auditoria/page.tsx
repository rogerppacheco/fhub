import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { BarraAcoesAuditoria } from "@/components/auditoria/barra-acoes";
import { ListaFilaAuditoria } from "@/components/auditoria/lista-fila-auditoria";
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
import { ABAS_AUDITORIA, abaValida, type AbaAuditoria } from "@/lib/auditoria-modelos";
import { exigirEmpresa } from "@/lib/sessao";
import { cn } from "@/lib/utils";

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
    <div className="flex h-[calc(100dvh-var(--topbar-height)-1.5rem)] flex-col gap-2 overflow-hidden max-lg:h-[calc(100dvh-var(--topbar-height)-4.75rem)]">
      {/* Cabeçalho único ultra-compacto: Título + 5 Abas + CTAs */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border pb-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5">
          <h1 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
            Auditoria
          </h1>
          <nav
            aria-label="Seções da auditoria"
            className="flex items-center gap-0.5 overflow-x-auto"
          >
            {ABAS_AUDITORIA.map(({ valor, rotulo }) => {
              const ativa = valor === aba;
              const href =
                valor === "lista"
                  ? `/t/${slug}/auditoria`
                  : `/t/${slug}/auditoria?aba=${valor}`;
              return (
                <Link
                  key={valor}
                  href={href}
                  aria-current={ativa ? "page" : undefined}
                  className={cn(
                    "inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors sm:text-[13px]",
                    ativa
                      ? "bg-nav-ativa text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {rotulo}
                </Link>
              );
            })}
          </nav>
        </div>

        <BarraAcoesAuditoria slug={slug} statusAtual={status} />
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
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
