"use client";

import { Calendar, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { BadgeStatus } from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  formatarMoedaBRL,
  periodoMesAtualSP,
  type DashboardResumo,
} from "@/lib/vendas-modelos";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  resumoInicial: DashboardResumo;
  dataInicioInicial: string;
  dataFimInicial: string;
};

function inteiro(v: unknown): string {
  if (typeof v === "number" && Number.isFinite(v)) return v.toLocaleString("pt-BR");
  return "—";
}

function percentual(v: unknown): string {
  if (typeof v === "number" && Number.isFinite(v)) {
    return `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
  }
  return "—";
}

function ordenarMapa(mapa: Record<string, number> | undefined): Array<[string, number]> {
  if (!mapa || typeof mapa !== "object") return [];
  return Object.entries(mapa)
    .filter(([, qtd]) => typeof qtd === "number" && qtd > 0)
    .sort((a, b) => b[1] - a[1]);
}

export function PainelDashboardVendas({
  slug,
  resumoInicial,
  dataInicioInicial,
  dataFimInicial,
}: Props) {
  const mesAtual = useMemo(() => periodoMesAtualSP(), []);
  const [resumo, setResumo] = useState<DashboardResumo>(resumoInicial);
  const [di, setDi] = useState(dataInicioInicial || mesAtual.dataInicio);
  const [df, setDf] = useState(dataFimInicial || mesAtual.dataFim);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const reqIdRef = useRef(0);

  const [prevInicial, setPrevInicial] = useState({
    resumoInicial,
    dataInicioInicial,
    dataFimInicial,
  });
  if (
    resumoInicial !== prevInicial.resumoInicial ||
    dataInicioInicial !== prevInicial.dataInicioInicial ||
    dataFimInicial !== prevInicial.dataFimInicial
  ) {
    setPrevInicial({ resumoInicial, dataInicioInicial, dataFimInicial });
    setResumo(resumoInicial);
    setDi(dataInicioInicial || mesAtual.dataInicio);
    setDf(dataFimInicial || mesAtual.dataFim);
  }

  useEffect(() => () => abortRef.current?.abort(), []);

  async function carregarPeriodo(novoDi: string, novoDf: string) {
    if (!novoDi || !novoDf) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++reqIdRef.current;

    setCarregando(true);
    setErro(null);

    try {
      const qs = new URLSearchParams({ data_inicio: novoDi, data_fim: novoDf });
      const res = await fetch(`/t/${slug}/vendas/dashboard-dados?${qs}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Erro ${res.status} ao carregar o resumo.`);
      }
      const dados = (await res.json()) as DashboardResumo;
      if (reqId === reqIdRef.current) {
        setResumo(dados);
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      if (reqId === reqIdRef.current) {
        setErro("Não foi possível atualizar o dashboard para este período.");
      }
    } finally {
      if (reqId === reqIdRef.current) {
        setCarregando(false);
      }
    }
  }

  const totalVendas = typeof resumo.total_vendas === "number" ? resumo.total_vendas : 0;
  const totalInstaladas = typeof resumo.total_instaladas === "number" ? resumo.total_instaladas : 0;
  const projVendas = typeof resumo.projecao_vendas === "number" ? resumo.projecao_vendas : null;
  const projInstaladas =
    typeof resumo.projecao_instaladas === "number" ? resumo.projecao_instaladas : null;
  const aproveitamento =
    typeof resumo.percentual_aproveitamento === "number"
      ? resumo.percentual_aproveitamento
      : totalVendas > 0
        ? (totalInstaladas / totalVendas) * 100
        : 0;

  const exibirComissao = resumo.exibir_comissao !== false;
  const comissaoEstimada =
    typeof resumo.comissao_estimada === "number" ? resumo.comissao_estimada : 0;
  const projComissao =
    typeof resumo.projecao_comissao === "number" ? resumo.projecao_comissao : null;

  const diretoria = resumo.diretoria_data;
  const exibirFinanceiro = Boolean(diretoria);

  const porStatus = useMemo(
    () => ordenarMapa(resumo.status_detalhado),
    [resumo.status_detalhado],
  );
  const totalStatus = useMemo(
    () => porStatus.reduce((acc, [, q]) => acc + q, 0),
    [porStatus],
  );
  const mixVelocidade = useMemo(
    () => ordenarMapa(diretoria?.mix_velocidade),
    [diretoria?.mix_velocidade],
  );
  const mixPagamento = useMemo(
    () => ordenarMapa(diretoria?.mix_pagamento),
    [diretoria?.mix_pagamento],
  );

  const ehMesAtual = di === mesAtual.dataInicio && df === mesAtual.dataFim;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto pr-0.5">
      {/* Barra de período do Dashboard */}
      <form
        className="flex shrink-0 flex-wrap items-end justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          void carregarPeriodo(di, df);
        }}
      >
        <div className="flex items-center gap-2">
          <Calendar className="size-4 text-primary" aria-hidden="true" />
          <div>
            <p className="text-xs font-medium text-muted-foreground">Período analisado</p>
            <p className="text-sm font-semibold text-foreground tabular-nums">
              {resumo.periodo || `${di} a ${df}`}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Início
            <Input
              type="date"
              value={di}
              onChange={(e) => setDi(e.target.value)}
              className="h-control-compact"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Fim
            <Input
              type="date"
              value={df}
              onChange={(e) => setDf(e.target.value)}
              className="h-control-compact"
            />
          </label>
          <Button type="submit" tamanho="pequeno" disabled={carregando}>
            Aplicar
          </Button>
          {!ehMesAtual ? (
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              disabled={carregando}
              onClick={() => {
                setDi(mesAtual.dataInicio);
                setDf(mesAtual.dataFim);
                void carregarPeriodo(mesAtual.dataInicio, mesAtual.dataFim);
              }}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Mês atual
            </Button>
          ) : null}
        </div>
      </form>

      {erro ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          {erro}
        </p>
      ) : null}

      {/* Cards de KPI principais */}
      {carregando ? (
        <div className="grid shrink-0 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-24 rounded-lg" />
          ))}
        </div>
      ) : (
        <div
          className={cn(
            "grid shrink-0 gap-3 sm:grid-cols-2",
            exibirFinanceiro ? "lg:grid-cols-4" : exibirComissao ? "lg:grid-cols-3" : "lg:grid-cols-2",
          )}
        >
          <div className="rounded-lg border border-border bg-card px-4 py-3">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Registradas
            </p>
            <p className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
              {inteiro(totalVendas)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              Projeção: {projVendas !== null ? Math.round(projVendas).toLocaleString("pt-BR") : "—"}
            </p>
          </div>

          <div className="rounded-lg border border-border bg-card px-4 py-3">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Instaladas
            </p>
            <p className="mt-1 text-2xl font-semibold text-success tabular-nums">
              {inteiro(totalInstaladas)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground tabular-nums">
              Conversão: {percentual(aproveitamento)} · Proj.:{" "}
              {projInstaladas !== null ? Math.round(projInstaladas).toLocaleString("pt-BR") : "—"}
            </p>
          </div>

          {exibirComissao ? (
            <div className="rounded-lg border border-border bg-card px-4 py-3">
              <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                Comissão estimada
              </p>
              <p className="mt-1 text-2xl font-semibold text-foreground tabular-nums">
                {formatarMoedaBRL(comissaoEstimada)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                Projeção: {projComissao !== null ? formatarMoedaBRL(projComissao) : "—"}
              </p>
            </div>
          ) : null}

          {exibirFinanceiro && diretoria ? (
            <div className="rounded-lg border border-primary/25 bg-accent/40 px-4 py-3">
              <p className="text-xs font-medium tracking-wide text-accent-foreground uppercase">
                Receita real / projetada
              </p>
              <p className="mt-1 text-xl font-semibold text-foreground tabular-nums">
                {formatarMoedaBRL(diretoria.faturamento_real)}
              </p>
              <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                Proj.: {formatarMoedaBRL(diretoria.faturamento_projetado)}
                {typeof diretoria.ticket_medio === "number" && diretoria.ticket_medio > 0
                  ? ` · Ticket: ${formatarMoedaBRL(diretoria.ticket_medio)}`
                  : ""}
              </p>
            </div>
          ) : null}
        </div>
      )}

      {/* Linha extra financeira para Diretoria/Admin (Margem + Ticket Médio) */}
      {!carregando && exibirFinanceiro && diretoria ? (
        <div className="grid shrink-0 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-border bg-card px-4 py-3">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Ticket médio (instaladas)
            </p>
            <p className="mt-1 text-lg font-semibold text-foreground tabular-nums">
              {formatarMoedaBRL(diretoria.ticket_medio ?? 0)}
            </p>
          </div>
          <div className="rounded-lg border border-border bg-card px-4 py-3">
            <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Margem estimada (receita − comissão)
            </p>
            <p className="mt-1 text-lg font-semibold text-foreground tabular-nums">
              {formatarMoedaBRL(diretoria.margem_estimada ?? 0)}
              {typeof diretoria.margem_percentual === "number" ? (
                <span className="ml-2 text-xs font-medium text-muted-foreground">
                  ({percentual(diretoria.margem_percentual)})
                </span>
              ) : null}
            </p>
          </div>
        </div>
      ) : null}

      {/* Detalhamento por status + Mix (quando Diretoria/Admin) */}
      <div className={cn("grid gap-3", exibirFinanceiro ? "lg:grid-cols-3" : "grid-cols-1")}>
        <div className={cn("rounded-lg border border-border bg-card p-4", exibirFinanceiro && "lg:col-span-2")}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-foreground">Detalhamento por status</h2>
            <span className="text-xs text-muted-foreground tabular-nums">
              {totalStatus.toLocaleString("pt-BR")} registros no recorte
            </span>
          </div>
          {porStatus.length > 0 ? (
            <ul className="mt-3 flex flex-col gap-2.5">
              {porStatus.map(([nome, qtd]) => {
                const pct = totalStatus > 0 ? (qtd / totalStatus) * 100 : 0;
                return (
                  <li key={nome} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <BadgeStatus>{nome}</BadgeStatus>
                      <span className="tabular-nums text-foreground">
                        <strong>{qtd.toLocaleString("pt-BR")}</strong>
                        <span className="ml-1.5 text-xs text-muted-foreground">
                          ({pct.toFixed(1)}%)
                        </span>
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary/75 transition-all"
                        style={{ width: `${Math.max(2, Math.min(100, pct))}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-3 text-sm text-muted-foreground">
              Nenhuma venda encontrada no período selecionado.
            </p>
          )}
        </div>

        {exibirFinanceiro ? (
          <div className="flex flex-col gap-3">
            <div className="rounded-lg border border-border bg-card p-4">
              <h2 className="text-sm font-semibold text-foreground">Mix de planos (instaladas)</h2>
              {mixVelocidade.length > 0 ? (
                <ul className="mt-2.5 divide-y divide-border text-sm">
                  {mixVelocidade.slice(0, 6).map(([plano, qtd]) => (
                    <li key={plano} className="flex items-center justify-between gap-2 py-1.5">
                      <span className="truncate text-muted-foreground">{plano}</span>
                      <span className="font-medium text-foreground tabular-nums">
                        {qtd.toLocaleString("pt-BR")}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">Sem instalações no período.</p>
              )}
            </div>

            <div className="rounded-lg border border-border bg-card p-4">
              <h2 className="text-sm font-semibold text-foreground">Formas de pagamento</h2>
              {mixPagamento.length > 0 ? (
                <ul className="mt-2.5 divide-y divide-border text-sm">
                  {mixPagamento.map(([forma, qtd]) => (
                    <li key={forma} className="flex items-center justify-between gap-2 py-1.5">
                      <span className="truncate text-muted-foreground">{forma}</span>
                      <span className="font-medium text-foreground tabular-nums">
                        {qtd.toLocaleString("pt-BR")}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-xs text-muted-foreground">Sem instalações no período.</p>
              )}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
