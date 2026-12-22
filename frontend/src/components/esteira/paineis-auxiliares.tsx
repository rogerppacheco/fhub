"use client";

import { Search, X } from "lucide-react";
import { useState } from "react";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatarDataCurta, formatarDuracaoSegundos } from "@/lib/esteira-modelos";

type NavegarFn = (opts: Record<string, string | number | undefined>) => void;

export function PainelGestaoAproveitamento({
  dados,
  mesAtual,
  onNavegar,
}: {
  dados: Record<string, unknown>;
  mesAtual: string;
  onNavegar: NavegarFn;
}) {
  const resumo = (dados.resumo as Record<string, unknown>) || {};
  const periodo = (dados.periodo as Record<string, unknown>) || {};
  const mesRef = mesAtual || String(periodo.mes_referencia ?? "");
  const porVendedor = Array.isArray(dados.por_vendedor)
    ? (dados.por_vendedor as Array<Record<string, unknown>>)
    : [];
  const pendOperacional = Array.isArray(dados.pendencias_operacional)
    ? (dados.pendencias_operacional as Array<Record<string, unknown>>)
    : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>
            Período:{" "}
            <strong className="font-medium text-foreground">
              {periodo.inicio ? formatarDataCurta(String(periodo.inicio)) : "—"} a{" "}
              {periodo.fim ? formatarDataCurta(String(periodo.fim)) : "—"}
            </strong>
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <label htmlFor="gestao-mes" className="text-xs text-muted-foreground">
            Mês:
          </label>
          <Input
            id="gestao-mes"
            type="month"
            value={mesRef}
            onChange={(e) => onNavegar({ mes: e.target.value, page: 1 })}
            className="h-control-compact w-36 text-xs"
          />
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <CardKpi rotulo="O.S. Abertas" valor={resumo.total_abertas} />
        <CardKpi rotulo="Instaladas" valor={resumo.instaladas} tom="positivo" />
        <CardKpi
          rotulo="Aproveitamento"
          valor={
            resumo.aproveitamento != null
              ? `${Number(resumo.aproveitamento).toLocaleString("pt-BR", {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1,
                })}%`
              : "—"
          }
        />
        <CardKpi rotulo="Agendadas" valor={resumo.agendadas} />
        <CardKpi rotulo="Pendentes" valor={resumo.pendentes} tom="alerta" />
        <CardKpi rotulo="Canceladas" valor={resumo.canceladas} tom="critico" />
      </div>

      <div className="grid min-h-0 flex-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card">
          {porVendedor.length > 0 ? (
            <AreaTabela className="rounded-none border-0">
              <TabelaOperacional className="min-w-0">
                <CabecalhoTabela>
                  <tr>
                    <Th>Vendedor</Th>
                    <Th>Cluster</Th>
                    <Th className="text-right">Abertas</Th>
                    <Th className="text-right">Inst.</Th>
                    <Th className="text-right">Aprov.</Th>
                    <Th className="text-right">Agend.</Th>
                    <Th className="text-right">Pend.</Th>
                    <Th className="text-right">Canc.</Th>
                  </tr>
                </CabecalhoTabela>
                <tbody>
                  {porVendedor.map((l, i) => (
                    <LinhaTabela key={String(l.vendedor_id ?? i)}>
                      <Td className="font-medium">{String(l.vendedor ?? "—")}</Td>
                      <Td className="text-xs text-muted-foreground">
                        {String(l.cluster ?? "—")}
                      </Td>
                      <Td className="text-right tabular-nums">{fmt(l.total)}</Td>
                      <Td className="text-right tabular-nums font-medium text-emerald-700 dark:text-emerald-300">
                        {fmt(l.instaladas)}
                      </Td>
                      <Td className="text-right tabular-nums font-medium">
                        {l.aproveitamento != null
                          ? `${Number(l.aproveitamento).toLocaleString("pt-BR", {
                              maximumFractionDigits: 1,
                            })}%`
                          : "—"}
                      </Td>
                      <Td className="text-right tabular-nums">{fmt(l.agend)}</Td>
                      <Td className="text-right tabular-nums">{fmt(l.pend)}</Td>
                      <Td className="text-right tabular-nums text-muted-foreground">
                        {fmt(l.canc)}
                      </Td>
                    </LinhaTabela>
                  ))}
                </tbody>
              </TabelaOperacional>
            </AreaTabela>
          ) : (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Sem detalhamento por vendedor neste período.
            </p>
          )}
        </div>

        <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card">
          <div className="shrink-0 border-b border-border px-3 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Pendências abertas por motivo ({pendOperacional.length})
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-border">
            {pendOperacional.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                Nenhuma pendência aberta.
              </p>
            ) : (
              pendOperacional.map((p, idx) => (
                <div
                  key={`${p.motivo}-${idx}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium" title={String(p.motivo ?? "")}>
                      {String(p.motivo ?? "—")}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      {String(p.tipo ?? "—")}
                    </div>
                  </div>
                  <BadgeStatus tom="alerta">{fmt(p.qtd)}</BadgeStatus>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PainelChurnTratamento({
  dados,
  buscaAtual,
  mesAtual,
  onNavegar,
}: {
  dados: Record<string, unknown>;
  buscaAtual: string;
  mesAtual: string;
  onNavegar: NavegarFn;
}) {
  const [busca, setBusca] = useState(buscaAtual);
  const lista = Array.isArray(dados.lista)
    ? (dados.lista as Array<Record<string, unknown>>)
    : [];
  const ranking = Array.isArray(dados.ranking)
    ? (dados.ranking as Array<Record<string, unknown>>)
    : [];
  const totais = (dados.totais as Record<string, unknown>) || {};
  const paginacao = (dados.paginacao as Record<string, unknown>) || {};
  const periodo = (dados.periodo as Record<string, unknown>) || {};
  const contagensNio = (dados.contagens_nio as Record<string, unknown>) || {};
  const mesRef = mesAtual || String(periodo.mes_referencia ?? "");
  const pageAtual = Number(paginacao.page ?? 1);
  const totalPages = Math.max(1, Number(paginacao.total_pages ?? 1));
  const totalLinhas = Number(paginacao.total ?? lista.length);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") onNavegar({ search: busca, page: 1 });
            }}
            placeholder="Buscar cliente, CPF, O.S. ou motivo…"
            className="h-control-compact pr-7 pl-8 text-xs"
            aria-label="Buscar churn"
          />
          {busca ? (
            <button
              type="button"
              onClick={() => {
                setBusca("");
                onNavegar({ search: "", page: 1 });
              }}
              className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              aria-label="Limpar busca"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>
        <Button
          type="button"
          tamanho="pequeno"
          onClick={() => onNavegar({ search: busca, page: 1 })}
        >
          Filtrar
        </Button>
        <div className="flex items-center gap-1.5">
          <label htmlFor="churn-mes" className="text-xs text-muted-foreground">
            Mês:
          </label>
          <Input
            id="churn-mes"
            type="month"
            value={mesRef === "todos" ? "" : mesRef}
            onChange={(e) => onNavegar({ mes: e.target.value, page: 1 })}
            className="h-control-compact w-36 text-xs"
          />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5 text-xs">
          <BadgeStatus tom="neutro">Base: {fmt(totais.churn_base)}</BadgeStatus>
          <BadgeStatus tom="alerta">Cruzados: {fmt(totais.linhas_lista)}</BadgeStatus>
          {Number(contagensNio.INADIMPLENTE ?? 0) > 0 ? (
            <BadgeStatus tom="negativo">
              Inadimplentes: {fmt(contagensNio.INADIMPLENTE)}
            </BadgeStatus>
          ) : null}
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-2.5 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card">
          {lista.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-muted-foreground">
              Nenhum churn encontrado neste filtro.
            </p>
          ) : (
            <>
              <AreaTabela className="rounded-none border-0">
                <TabelaOperacional className="min-w-0">
                  <CabecalhoTabela>
                    <tr>
                      <Th>Cliente / CPF</Th>
                      <Th>O.S. / Venda</Th>
                      <Th>Motivo / Tipo</Th>
                      <Th>Vendedor</Th>
                      <Th>Situação Nio</Th>
                    </tr>
                  </CabecalhoTabela>
                  <tbody>
                    {lista.map((l, i) => {
                      const sit = String(l.situacao_nio ?? "NAO_CONSULTADO");
                      const debito = (l.debito_nio as Record<string, unknown> | null) || null;
                      return (
                        <LinhaTabela key={String(l.churn_id ?? i)}>
                          <Td>
                            <div className="font-medium">
                              {String(l.nome_cliente || "—")}
                            </div>
                            <div className="text-xs text-muted-foreground tabular-nums">
                              {String(l.cpf_cliente || "—")}
                            </div>
                          </Td>
                          <Td className="tabular-nums">
                            <div className="font-medium">{String(l.pedido || "—")}</div>
                            <div className="text-xs text-muted-foreground">
                              {l.venda_id ? `#${String(l.venda_id)}` : "Sem venda CRM"}
                              {l.dt_retirada
                                ? ` · ${formatarDataCurta(String(l.dt_retirada))}`
                                : ""}
                            </div>
                          </Td>
                          <Td>
                            <BadgeStatus tom="alerta">
                              {String(l.DS_MOTIVO_RETIRADA || l.motivo_retirada || "—")}
                            </BadgeStatus>
                            {l.TP_RETIRADA ? (
                              <div className="mt-0.5 text-[11px] text-muted-foreground">
                                {String(l.TP_RETIRADA)}
                              </div>
                            ) : null}
                          </Td>
                          <Td className="text-xs font-medium">
                            {String(l.vendedor || "—")}
                          </Td>
                          <Td>
                            <BadgeStatus
                              tom={
                                sit === "ADIMPLENTE"
                                  ? "positivo"
                                  : sit === "INADIMPLENTE"
                                    ? "negativo"
                                    : sit === "A_VENCER"
                                      ? "alerta"
                                      : "neutro"
                              }
                            >
                              {rotuloSituacaoNio(sit)}
                            </BadgeStatus>
                            {debito && Number(debito.valor_vencido ?? 0) > 0 ? (
                              <div className="mt-0.5 text-[11px] tabular-nums text-rose-700 dark:text-rose-300">
                                {Number(debito.valor_vencido).toLocaleString("pt-BR", {
                                  style: "currency",
                                  currency: "BRL",
                                })}
                              </div>
                            ) : null}
                          </Td>
                        </LinhaTabela>
                      );
                    })}
                  </tbody>
                </TabelaOperacional>
              </AreaTabela>
              <div className="flex shrink-0 items-center justify-between border-t border-border px-3 py-1.5 text-xs text-muted-foreground">
                <span className="tabular-nums">
                  {totalLinhas} registro(s) · Página {pageAtual} de {totalPages}
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    disabled={pageAtual <= 1}
                    onClick={() => onNavegar({ page: pageAtual - 1 })}
                  >
                    ‹
                  </Button>
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    disabled={pageAtual >= totalPages}
                    onClick={() => onNavegar({ page: pageAtual + 1 })}
                  >
                    ›
                  </Button>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-card">
          <div className="shrink-0 border-b border-border px-3 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Ranking consultores ({ranking.length})
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-border">
            {ranking.length === 0 ? (
              <p className="px-3 py-6 text-center text-xs text-muted-foreground">
                Sem consultores no ranking.
              </p>
            ) : (
              ranking.map((r, i) => (
                <div
                  key={`${r.vendedor_id ?? i}`}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                >
                  <span className="truncate font-medium">
                    {r.posicao ? `${String(r.posicao)}º ` : ""}
                    {String(r.vendedor ?? "—")}
                  </span>
                  <BadgeStatus tom="neutro">{fmt(r.total_churn)}</BadgeStatus>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function PainelTempoEsteira({
  dados,
  dataDiaAtual,
  onNavegar,
}: {
  dados: Record<string, unknown>;
  dataDiaAtual: string;
  onNavegar: NavegarFn;
}) {
  const metricas = (dados.metricas as Record<string, unknown>) || dados;
  const modulos = (metricas.modulos as Record<string, unknown>) || {};
  const esteira = (modulos.ESTEIRA as Record<string, unknown>) || metricas;
  const linhas = Array.isArray(esteira.linhas)
    ? (esteira.linhas as Array<Record<string, unknown>>)
    : [];
  const dataRef = dataDiaAtual || String(dados.data_ref ?? "");

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          Sessões finalizadas no módulo <strong className="text-foreground">Esteira</strong>
        </p>
        <div className="flex items-center gap-1.5">
          <label htmlFor="tempo-data" className="text-xs text-muted-foreground">
            Data:
          </label>
          <Input
            id="tempo-data"
            type="date"
            value={dataRef}
            onChange={(e) => onNavegar({ data_dia: e.target.value, page: 1 })}
            className="h-control-compact w-36 text-xs"
          />
        </div>
      </div>

      <div className="grid shrink-0 grid-cols-2 gap-2 sm:grid-cols-4">
        <CardKpi rotulo="Sessões" valor={esteira.qtd ?? 0} />
        <CardKpi rotulo="Tempo médio" valor={formatarDuracaoSegundos(esteira.media)} />
        <CardKpi rotulo="Mediana" valor={formatarDuracaoSegundos(esteira.mediana)} />
        <CardKpi rotulo="Outliers (>15m)" valor={esteira.outliers ?? 0} tom="alerta" />
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card">
        {linhas.length > 0 ? (
          <AreaTabela className="rounded-none border-0">
            <TabelaOperacional className="min-w-0">
              <CabecalhoTabela>
                <tr>
                  <Th>Operador</Th>
                  <Th className="text-right">Sessões</Th>
                  <Th className="text-right">Média</Th>
                  <Th className="text-right">Mediana</Th>
                  <Th className="text-right">Máximo</Th>
                  <Th className="text-right">Total</Th>
                  <Th className="text-right">Outliers</Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {linhas.map((l, i) => (
                  <LinhaTabela key={`${l.nome ?? i}`}>
                    <Td className="font-medium">{String(l.nome ?? "—")}</Td>
                    <Td className="text-right tabular-nums">{fmt(l.qtd)}</Td>
                    <Td className="text-right tabular-nums font-medium">
                      {formatarDuracaoSegundos(l.media)}
                    </Td>
                    <Td className="text-right tabular-nums">
                      {formatarDuracaoSegundos(l.mediana)}
                    </Td>
                    <Td className="text-right tabular-nums text-muted-foreground">
                      {formatarDuracaoSegundos(l.maximo)}
                    </Td>
                    <Td className="text-right tabular-nums text-muted-foreground">
                      {formatarDuracaoSegundos(l.total)}
                    </Td>
                    <Td className="text-right tabular-nums">{fmt(l.outliers)}</Td>
                  </LinhaTabela>
                ))}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        ) : (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            Sem sessões finalizadas na Esteira em{" "}
            {dataRef ? formatarDataCurta(dataRef) : "hoje"}.
          </p>
        )}
      </div>
    </div>
  );
}

function CardKpi({
  rotulo,
  valor,
  tom,
}: {
  rotulo: string;
  valor: unknown;
  tom?: "positivo" | "alerta" | "critico";
}) {
  const cor =
    tom === "positivo"
      ? "text-emerald-700 dark:text-emerald-300"
      : tom === "alerta"
        ? "text-amber-700 dark:text-amber-300"
        : tom === "critico"
          ? "text-rose-700 dark:text-rose-300"
          : "text-foreground";
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2">
      <p className="text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        {rotulo}
      </p>
      <p className={`mt-0.5 text-xl font-semibold tabular-nums ${cor}`}>{fmt(valor)}</p>
    </div>
  );
}

function rotuloSituacaoNio(situacao: string) {
  if (situacao === "ADIMPLENTE") return "Adimplente";
  if (situacao === "INADIMPLENTE") return "Inadimplente";
  if (situacao === "A_VENCER") return "A vencer";
  if (situacao === "ERRO") return "Erro consulta";
  return "Não consultado";
}

function fmt(v: unknown) {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "number") return v.toLocaleString("pt-BR");
  return String(v);
}
