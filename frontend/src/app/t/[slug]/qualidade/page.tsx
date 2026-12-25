import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { BarraAcoesQualidade, MenuAcoesQualidade } from "@/components/qualidade/barra-acoes";
import {
  ListaContratosQualidade,
  type ContratoQualidade,
  type StatusTratamentoOpcao,
} from "@/components/qualidade/lista-contratos";
import { NavegacaoAbasQualidade } from "@/components/qualidade/navegacao-abas";
import { Button } from "@/components/ui/button";
import type { ItemKpi } from "@/components/ui/faixa-kpis";
import { CASCA_OPERACAO } from "@/lib/classes-operacao";
import { mesIsoAtualSP } from "@/lib/datas";
import {
  obterDashboardFpdNio,
  obterDashboardQualidade,
  obterEnviosCobranca,
  obterFaltamNoCrm,
  obterFocoTratamento,
  obterStatusTratamento,
} from "@/lib/qualidade";
import {
  montarKpisQualidade,
  rotuloLinhaFaixaNio,
  textoBadgeNaoVinculadas,
  valorCelulaDashboardNio,
} from "@/lib/qualidade-kpis";
import { abaQualidadeValida, type AbaQualidade } from "@/lib/qualidade-modelos";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = { title: "Qualidade" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

function texto(v: unknown) {
  const x = Array.isArray(v) ? v[0] : v;
  return typeof x === "string" && x ? x : "";
}

function RodapePaginacao({
  slug,
  mes,
  aba,
  total,
  mostrando,
  pagina,
  totalPaginas,
}: {
  slug: string;
  mes: string;
  aba: AbaQualidade;
  total: number;
  mostrando: number;
  pagina: number;
  totalPaginas: number;
}) {
  const href = (p: number) => {
    const sp = new URLSearchParams({ mes });
    if (aba !== "tratamento") sp.set("aba", aba);
    if (p > 1) sp.set("page", String(p));
    return `/t/${slug}/qualidade?${sp.toString()}`;
  };

  return (
    <footer className="flex shrink-0 items-center justify-between gap-2 text-xs text-muted-foreground">
      <span className="tabular-nums">
        {total === 0
          ? "0 registros"
          : `Mostrando ${mostrando} de ${total} contrato(s) · pág. ${pagina}/${totalPaginas}`}
      </span>
      <div className="flex items-center gap-1.5">
        {pagina > 1 ? (
          <Link
            href={href(pagina - 1)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-foreground hover:bg-muted"
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
            Anterior
          </Link>
        ) : (
          <span className="inline-flex h-7 items-center gap-1 rounded-md border border-border/60 px-2.5 opacity-50">
            <ChevronLeft className="size-3.5" aria-hidden="true" />
            Anterior
          </span>
        )}
        {pagina < totalPaginas ? (
          <Link
            href={href(pagina + 1)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-foreground hover:bg-muted"
          >
            Próxima
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </Link>
        ) : (
          <span className="inline-flex h-7 items-center gap-1 rounded-md border border-border/60 px-2.5 opacity-50">
            Próxima
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </span>
        )}
      </div>
    </footer>
  );
}

function TabelaDashboardNio({ dados }: { dados: Record<string, unknown> }) {
  const colunas = Array.isArray(dados.colunas) ? (dados.colunas as Array<Record<string, unknown>>) : [];
  const linhas = Array.isArray(dados.linhas) ? (dados.linhas as Array<Record<string, unknown>>) : [];
  if (colunas.length === 0 || linhas.length === 0) {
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
            <Th>Indicador</Th>
            {colunas.map((coluna) => (
              <Th key={String(coluna.mes_fatura || coluna.mes || coluna.label)} className="text-right">
                {String(coluna.label || coluna.mes || "—")}
              </Th>
            ))}
          </tr>
        </CabecalhoTabela>
        <tbody>
          {linhas.map((linha, i) => (
            <LinhaTabela key={String(linha.chave ?? i)}>
              <Td className="font-medium">{rotuloLinhaFaixaNio(linha.chave, linha.label)}</Td>
              {colunas.map((coluna) => (
                <Td
                  key={`${String(linha.chave ?? i)}-${String(coluna.mes_fatura || coluna.mes)}`}
                  className="text-right tabular-nums"
                >
                  {String(linha.tipo || "") === "header"
                    ? String(coluna.label || coluna.mes || "—")
                    : valorCelulaDashboardNio(coluna, linha)}
                </Td>
              ))}
            </LinhaTabela>
          ))}
        </tbody>
      </TabelaOperacional>
    </AreaTabela>
  );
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
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <AreaTabela>
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Registro</Th>
              <Th>Status</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {itens.map((item, i) => (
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
      <p className="shrink-0 text-xs text-muted-foreground tabular-nums">
        {itens.length} registro(s) carregado(s)
      </p>
    </div>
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
  const mes = texto(busca.mes) || mesIsoAtualSP();
  const aba = abaQualidadeValida(busca.aba);
  const paginaRaw = Number.parseInt(texto(busca.page), 10);
  const pagina = Number.isFinite(paginaRaw) && paginaRaw > 0 ? paginaRaw : 1;

  const [focoRes, statusRes] = await Promise.all([
    obterFocoTratamento(slug),
    obterStatusTratamento(slug),
  ]);
  const indicador = focoRes.ok ? String(focoRes.dados.indicador || "FPD") : "FPD";
  const segmento = focoRes.ok ? String(focoRes.dados.segmento || "") : "";
  const statusOpcoes = statusRes.ok ? statusOpcoesDe(statusRes.dados) : [];

  let corpo: ReactNode;
  let kpisFaixa: ItemKpi[] = [];

  if (aba === "painel") {
    const dash = await obterDashboardQualidade(slug, mes, { page: String(pagina) });
    if (!dash.ok) return <AvisoDeListagem motivo={dash.motivo} />;
    kpisFaixa = montarKpisQualidade(dash.dados);
    const contratos = (dash.dados.contratos as ContratoQualidade[]) || [];
    const total = Number(dash.dados.total ?? contratos.length);
    const totalPaginas = Math.max(1, Number(dash.dados.total_pages ?? 1));
    const paginaAtual = Math.min(Number(dash.dados.page ?? pagina), totalPaginas);
    corpo = (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <ListaContratosQualidade slug={slug} contratos={contratos} statusOpcoes={statusOpcoes} />
        <RodapePaginacao
          slug={slug}
          mes={mes}
          aba={aba}
          total={total}
          mostrando={contratos.length}
          pagina={paginaAtual}
          totalPaginas={totalPaginas}
        />
      </div>
    );
  } else if (aba === "dash_nio") {
    const dash = await obterDashboardFpdNio(slug, mes);
    if (!dash.ok) return <AvisoDeListagem motivo={dash.motivo} />;
    kpisFaixa = montarKpisQualidade(dash.dados);
    const badgeNio = textoBadgeNaoVinculadas(dash.dados);
    corpo = (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {badgeNio ? (
          <p className="rounded-md border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
            {badgeNio}
            {typeof dash.dados.linhas_vinculadas_crm === "number"
              ? ` · vinculadas ${dash.dados.linhas_vinculadas_crm} · total ${dash.dados.total_planilha ?? "—"}`
              : ""}
          </p>
        ) : null}
        <TabelaDashboardNio dados={dash.dados} />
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
    const dash = await obterDashboardQualidade(slug, mes, {
      fila: "tratamento",
      page: String(pagina),
    });
    if (!dash.ok) return <AvisoDeListagem motivo={dash.motivo} />;
    kpisFaixa = montarKpisQualidade(dash.dados);
    const contratos = (dash.dados.contratos as ContratoQualidade[]) || [];
    const total = Number(dash.dados.total ?? contratos.length);
    const totalPaginas = Math.max(1, Number(dash.dados.total_pages ?? 1));
    const paginaAtual = Math.min(Number(dash.dados.page ?? pagina), totalPaginas);
    corpo = (
      <div className="flex min-h-0 flex-1 flex-col gap-2">
        <ListaContratosQualidade slug={slug} contratos={contratos} statusOpcoes={statusOpcoes} />
        <RodapePaginacao
          slug={slug}
          mes={mes}
          aba={aba}
          total={total}
          mostrando={contratos.length}
          pagina={paginaAtual}
          totalPaginas={totalPaginas}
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
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">Qualidade</h1>
          <NavegacaoAbasQualidade slug={slug} aba={aba} mes={mes} />
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="flex items-center gap-1 text-xs">
            <Button asChild tamanho="pequeno" variante="contorno">
              <Link
                aria-label="Mês anterior"
                href={`/t/${slug}/qualidade?mes=${mesAnterior}${aba !== "tratamento" ? `&aba=${aba}` : ""}`}
              >
                ←
              </Link>
            </Button>
            <span className="min-w-[4.5rem] text-center font-medium tabular-nums">{mes}</span>
            <Button asChild tamanho="pequeno" variante="contorno">
              <Link
                aria-label="Próximo mês"
                href={`/t/${slug}/qualidade?mes=${mesProximo}${aba !== "tratamento" ? `&aba=${aba}` : ""}`}
              >
                →
              </Link>
            </Button>
          </div>
          <MenuAcoesQualidade slug={slug} mes={mes} aba={aba} />
        </div>
      </header>

      <BarraAcoesQualidade
        slug={slug}
        indicador={indicador}
        segmento={segmento}
        kpis={kpisFaixa}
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
