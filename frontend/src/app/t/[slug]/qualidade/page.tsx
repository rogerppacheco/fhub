import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { BarraAcoesQualidade } from "@/components/qualidade/barra-acoes";
import {
  ListaContratosQualidade,
  type ContratoQualidade,
  type StatusTratamentoOpcao,
} from "@/components/qualidade/lista-contratos";
import {
  abaQualidadeValida,
  NavegacaoAbasQualidade,
} from "@/components/qualidade/navegacao-abas";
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
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        Nenhum registro neste recorte.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {itens.slice(0, 100).map((item, i) => (
        <li
          key={String(item.id ?? item.os ?? item.contrato ?? i)}
          className="flex flex-wrap justify-between gap-2 px-4 py-3 text-sm"
        >
          <span className="font-medium">
            {String(
              item.cliente_nome ||
                item.nome_cliente ||
                item.cliente ||
                item.contrato ||
                item.os ||
                item.nr_ordem ||
                `Item #${item.id ?? i + 1}`,
            )}
          </span>
          <span className="text-muted-foreground">
            {[item.status_contrato, item.status_tratamento_nome, item.status, item.match_status, item.fila_label]
              .filter(Boolean)
              .map(String)
              .join(" · ") || "—"}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Kpis({ dados }: { dados: Record<string, unknown> }) {
  const kpis = (dados.kpis as Record<string, unknown> | undefined) || {};
  const entradas = Object.entries(kpis).filter(
    ([, v]) => typeof v === "number" || typeof v === "string",
  );
  if (entradas.length === 0) return null;
  return (
    <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {entradas.slice(0, 12).map(([chave, valor]) => (
        <div key={chave} className="rounded-2xl border border-border bg-card p-4">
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
      <div className="flex flex-col gap-4">
        <Kpis dados={dash.dados} />
        {periodos.ok ? (
          <p className="text-sm text-muted-foreground">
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
      <div className="flex flex-col gap-4">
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
      <div className="flex flex-col gap-4">
        <Kpis dados={dash.dados} />
        <p className="text-sm text-muted-foreground">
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
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Qualidade</h1>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Tratamento FPD, dashboard Nio, faltantes no CRM e gestão de envios desta empresa.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm">
          <Link
            className="rounded-lg border border-border px-3 py-1.5 hover:bg-muted"
            href={`/t/${slug}/qualidade?mes=${mesAnterior}${aba !== "tratamento" ? `&aba=${aba}` : ""}`}
          >
            ←
          </Link>
          <span className="min-w-[5.5rem] text-center font-medium">{mes}</span>
          <Link
            className="rounded-lg border border-border px-3 py-1.5 hover:bg-muted"
            href={`/t/${slug}/qualidade?mes=${mesProximo}${aba !== "tratamento" ? `&aba=${aba}` : ""}`}
          >
            →
          </Link>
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
      {corpo}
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
