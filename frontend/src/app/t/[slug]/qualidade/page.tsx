import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { BarraAcoesQualidade } from "@/components/qualidade/barra-acoes";
import {
  ListaContratosQualidade,
  type ContratoQualidade,
  type StatusTratamentoOpcao,
} from "@/components/qualidade/lista-contratos";
import { NavegacaoAbasQualidade } from "@/components/qualidade/navegacao-abas";
import { abaQualidadeValida } from "@/lib/qualidade-modelos";
import { CASCA_OPERACAO } from "@/components/ui/barra-filtros";
import { Button } from "@/components/ui/button";
import {
  obterDashboardFpdNio,
  obterDashboardQualidade,
  obterEnviosCobranca,
  obterFaltamNoCrm,
  obterFocoTratamento,
  obterPeriodosQualidade,
  obterStatusTratamento,
} from "@/lib/qualidade";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = { title: "Qualidade" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

function mesAtual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function texto(v: unknown) {
  const x = Array.isArray(v) ? v[0] : v;
  return typeof x === "string" && x ? x : "";
}

function ListaGenerica({ itens }: { itens: Array<Record<string, unknown>> }) {
  if (itens.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Nenhum registro neste recorte.
      </p>
    );
  }
  return (
    <AreaTabela>
      <TabelaOperacional>
        <CabecalhoTabela>
          <tr>
            <Th>Registro</Th>
            <Th>Status</Th>
          </tr>
        </CabecalhoTabela>
        <tbody>
          {itens.slice(0, 100).map((item, i) => (
            <LinhaTabela key={String(item.id ?? item.os ?? item.contrato ?? i)}>
              <Td className="font-medium">
                {String(
                  item.cliente_nome ||
                    item.nome_cliente ||
                    item.cliente ||
                    item.contrato ||
                    item.os ||
                    item.nr_ordem ||
                    `Item #${item.id ?? i + 1}`,
                )}
              </Td>
              <Td>
                <BadgeStatus>
                  {[
                    item.status_contrato,
                    item.status_tratamento_nome,
                    item.status,
                    item.match_status,
                    item.fila_label,
                  ]
                    .filter(Boolean)
                    .map(String)
                    .join(" · ") || "—"}
                </BadgeStatus>
              </Td>
            </LinhaTabela>
          ))}
        </tbody>
      </TabelaOperacional>
    </AreaTabela>
  );
}

function Kpis({ dados }: { dados: Record<string, unknown> }) {
  const kpis = (dados.kpis as Record<string, unknown> | undefined) || {};
  const entradas = Object.entries(kpis).filter(
    ([, v]) => typeof v === "number" || typeof v === "string",
  );
  if (entradas.length === 0) return null;
  return (
    <dl className="grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {entradas.slice(0, 12).map(([chave, valor]) => (
        <div key={chave} className="rounded-lg border border-border bg-card px-3 py-2.5">
          <dt className="text-sm text-muted-foreground">{chave.replaceAll("_", " ")}</dt>
          <dd className="mt-1 text-lg font-semibold">{String(valor)}</dd>
        </div>
      ))}
    </dl>
  );
}

function statusOpcoesDe(raw: unknown): StatusTratamentoOpcao[] {
  if (!raw || typeof raw !== "object") return [];
  const lista = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as { status?: unknown }).status)
      ? (raw as { status: unknown[] }).status
      : [];
  return lista
    .map((s) => {
      if (!s || typeof s !== "object") return null;
      const o = s as Record<string, unknown>;
      const id = Number(o.id);
      if (!Number.isFinite(id)) return null;
      return { id, nome: String(o.nome || `#${id}`), cor: o.cor ? String(o.cor) : undefined };
    })
    .filter(Boolean) as StatusTratamentoOpcao[];
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  await exigirEmpresa(slug);
  const mes = texto(busca.mes) || mesAtual();
  const aba = abaQualidadeValida(busca.aba);

  const [focoRes, statusRes, periodos] = await Promise.all([
    obterFocoTratamento(slug),
    obterStatusTratamento(slug),
    obterPeriodosQualidade(slug),
  ]);
  const indicador = focoRes.ok ? String(focoRes.dados.indicador || "FPD") : "FPD";
  const segmento = focoRes.ok ? String(focoRes.dados.segmento || "") : "";
  const statusOpcoes = statusRes.ok ? statusOpcoesDe(statusRes.dados) : [];

  let corpo: ReactNode;
  let filas: Record<string, number> = {};

  if (aba === "painel") {
    const dash = await obterDashboardQualidade(slug, mes);
    if (!dash.ok) return <AvisoDeListagem motivo={dash.motivo} />;
    filas = (dash.dados.filas as Record<string, number>) || {};
    corpo = (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <Kpis dados={dash.dados} />
        {periodos.ok ? (
          <p className="shrink-0 text-sm text-muted-foreground">
            Períodos disponíveis · mês ativo {dash.dados.label || mes}
          </p>
        ) : null}
        <ListaContratosQualidade
          slug={slug}
          contratos={(dash.dados.contratos as ContratoQualidade[]) || []}
          statusOpcoes={statusOpcoes}
        />
      </div>
    );
  } else if (aba === "dash_nio") {
    const dash = await obterDashboardFpdNio(slug, mes);
    if (!dash.ok) return <AvisoDeListagem motivo={dash.motivo} />;
    const itens = Array.isArray(dash.dados)
      ? (dash.dados as Array<Record<string, unknown>>)
      : ((dash.dados.contratos ||
          dash.dados.resultados ||
          dash.dados.results ||
          []) as Array<Record<string, unknown>>);
    corpo = (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <Kpis dados={dash.dados} />
        <ListaGenerica itens={itens} />
      </div>
    );
  } else if (aba === "faltam") {
    const lista = await obterFaltamNoCrm(slug, mes);
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    const raw = lista.dados;
    const itens = Array.isArray(raw)
      ? (raw as Array<Record<string, unknown>>)
      : ((raw.resultados || raw.results || raw.itens || []) as Array<Record<string, unknown>>);
    corpo = <ListaGenerica itens={itens} />;
  } else if (aba === "envios") {
    const lista = await obterEnviosCobranca(slug);
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    const raw = lista.dados;
    const itens = Array.isArray(raw)
      ? (raw as Array<Record<string, unknown>>)
      : ((raw.resultados || raw.results || raw.envios || []) as Array<Record<string, unknown>>);
    corpo = <ListaGenerica itens={itens} />;
  } else {
    const dash = await obterDashboardQualidade(slug, mes, { fila: "tratamento" });
    if (!dash.ok) return <AvisoDeListagem motivo={dash.motivo} />;
    filas = (dash.dados.filas as Record<string, number>) || {};
    corpo = (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        <Kpis dados={dash.dados} />
        <p className="shrink-0 text-sm text-muted-foreground">
          {dash.dados.total ?? 0} contrato(s) · pág. {dash.dados.page ?? 1}/
          {dash.dados.total_pages ?? 1}
        </p>
        <ListaContratosQualidade
          slug={slug}
          contratos={(dash.dados.contratos as ContratoQualidade[]) || []}
          statusOpcoes={statusOpcoes}
        />
      </div>
    );
  }

  const mesAnterior = (() => {
    const [y, m] = mes.split("-").map(Number);
    const d = new Date(y, m - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  })();
  const mesProximo = (() => {
    const [y, m] = mes.split("-").map(Number);
    const d = new Date(y, m, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  })();

  return (
    <div className={CASCA_OPERACAO}>
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="flex h-control-compact items-center text-lg font-semibold tracking-tight">
          Qualidade
        </h1>
        <div className="ml-auto flex items-center gap-1.5 text-sm">
          <Button asChild tamanho="pequeno" variante="contorno">
            <Link
              href={`/t/${slug}/qualidade?mes=${mesAnterior}${aba !== "tratamento" ? `&aba=${aba}` : ""}`}
            >
              ←
            </Link>
          </Button>
          <span className="min-w-[5.5rem] text-center font-medium">{mes}</span>
          <Button asChild tamanho="pequeno" variante="contorno">
            <Link
              href={`/t/${slug}/qualidade?mes=${mesProximo}${aba !== "tratamento" ? `&aba=${aba}` : ""}`}
            >
              →
            </Link>
          </Button>
        </div>
      </div>
      <NavegacaoAbasQualidade slug={slug} aba={aba} mes={mes} />
      <BarraAcoesQualidade
        slug={slug}
        mes={mes}
        aba={aba}
        indicador={indicador}
        segmento={segmento}
        filas={filas}
      />
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{corpo}</div>
    </div>
  );
}

export default function PaginaQualidade({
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
