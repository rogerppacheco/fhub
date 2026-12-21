"use client";

import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  DollarSign,
  RotateCcw,
  ShoppingCart,
  TrendingUp,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatarMoedaBRL, periodoMesAtualSP } from "@/lib/vendas-modelos";
import type { VisaoGeralTenant } from "@/lib/visao-geral";
import { cn } from "@/lib/utils";

const NOMES_MESES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

function rotuloMesAno(ano: number, mes: number): string {
  const nome = NOMES_MESES[mes - 1] ?? String(mes).padStart(2, "0");
  return `${nome} de ${ano}`;
}

function opcoesUltimosMeses(anoBase: number, mesBase: number, quantidade = 12) {
  const lista: Array<{ ano: number; mes: number; chave: string; rotulo: string }> = [];
  let a = anoBase;
  let m = mesBase;
  for (let i = 0; i < quantidade; i++) {
    lista.push({
      ano: a,
      mes: m,
      chave: `${a}-${String(m).padStart(2, "0")}`,
      rotulo: `${NOMES_MESES[m - 1]}/${a}`,
    });
    m -= 1;
    if (m < 1) {
      m = 12;
      a -= 1;
    }
  }
  return lista;
}

function inteiro(v: number): string {
  return v.toLocaleString("pt-BR");
}

type Props = {
  slug: string;
  dadosIniciais: VisaoGeralTenant;
  podeVerEquipe: boolean;
};

export function CockpitTenant({ slug, dadosIniciais, podeVerEquipe }: Props) {
  const mesAtual = useMemo(() => periodoMesAtualSP(), []);
  const opcoesMes = useMemo(
    () => opcoesUltimosMeses(mesAtual.ano, mesAtual.mes, 12),
    [mesAtual.ano, mesAtual.mes],
  );

  const [dados, setDados] = useState<VisaoGeralTenant>(dadosIniciais);
  const [ano, setAno] = useState(dadosIniciais.competencia.ano);
  const [mes, setMes] = useState(dadosIniciais.competencia.mes);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const reqIdRef = useRef(0);

  useEffect(() => () => abortRef.current?.abort(), []);

  async function selecionarCompetencia(novoAno: number, novoMes: number) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    const reqId = ++reqIdRef.current;

    setAno(novoAno);
    setMes(novoMes);
    setCarregando(true);
    setErro(null);

    try {
      const qs = new URLSearchParams({
        ano: String(novoAno),
        mes: String(novoMes),
      });
      const res = await fetch(`/t/${slug}/visao-geral-dados?${qs}`, {
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Erro ${res.status}`);
      }
      const novo = (await res.json()) as VisaoGeralTenant;
      if (reqId === reqIdRef.current) {
        setDados(novo);
      }
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      if (reqId === reqIdRef.current) {
        setErro("Não foi possível carregar os indicadores deste mês.");
      }
    } finally {
      if (reqId === reqIdRef.current) {
        setCarregando(false);
      }
    }
  }

  function deslocarMes(delta: number) {
    let novoMes = mes + delta;
    let novoAno = ano;
    if (novoMes < 1) {
      novoMes = 12;
      novoAno -= 1;
    } else if (novoMes > 12) {
      novoMes = 1;
      novoAno += 1;
    }
    void selecionarCompetencia(novoAno, novoMes);
  }

  const ehMesAtual = ano === mesAtual.ano && mes === mesAtual.mes;
  const hrefVendas = podeVerEquipe
    ? `/t/${slug}/vendas?aba=equipe&data_inicio=${dados.competencia.data_inicio}&data_fim=${dados.competencia.data_fim}`
    : `/t/${slug}/vendas?data_inicio=${dados.competencia.data_inicio}&data_fim=${dados.competencia.data_fim}`;
  const hrefDashboard = `/t/${slug}/vendas?aba=dashboard&data_inicio=${dados.competencia.data_inicio}&data_fim=${dados.competencia.data_fim}`;

  return (
    <div className="flex flex-col gap-5">
      {/* Barra de competência (mês atual + seletor rápido) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Indicadores do negócio
          </p>
          <p className="mt-0.5 text-base font-semibold text-foreground">
            {rotuloMesAno(ano, mes)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            aria-label="Mês anterior"
            disabled={carregando}
            onClick={() => deslocarMes(-1)}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>

          <select
            aria-label="Selecionar mês de competência"
            value={`${ano}-${String(mes).padStart(2, "0")}`}
            disabled={carregando}
            onChange={(e) => {
              const [aStr, mStr] = e.target.value.split("-");
              const a = Number(aStr);
              const m = Number(mStr);
              if (Number.isFinite(a) && Number.isFinite(m)) {
                void selecionarCompetencia(a, m);
              }
            }}
            className="h-control-compact rounded-md border border-input bg-card px-2.5 text-sm font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30"
          >
            {opcoesMes.map((op) => (
              <option key={op.chave} value={op.chave}>
                {op.rotulo}
              </option>
            ))}
          </select>

          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            aria-label="Próximo mês"
            disabled={carregando || ehMesAtual}
            onClick={() => deslocarMes(1)}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>

          {!ehMesAtual ? (
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              disabled={carregando}
              onClick={() => void selecionarCompetencia(mesAtual.ano, mesAtual.mes)}
            >
              <RotateCcw className="size-3.5" aria-hidden="true" />
              Mês atual
            </Button>
          ) : null}
        </div>
      </div>

      {erro ? (
        <p
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
        >
          {erro}
        </p>
      ) : null}

      {/* BLOCO FINANCEIRO — somente Diretoria / Admin */}
      {dados.exibir_financeiro && dados.financeiro ? (
        <section aria-labelledby="cockpit-financeiro-titulo" className="flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <DollarSign className="size-4 text-primary" aria-hidden="true" />
              <h2
                id="cockpit-financeiro-titulo"
                className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
              >
                Financeiro (Diretoria)
              </h2>
            </div>
            <Link
              href={hrefDashboard}
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Abrir Dashboard de Vendas
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </div>

          {carregando ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24 rounded-lg" />
              ))}
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Link
                href={hrefDashboard}
                className="group rounded-lg border border-primary/25 bg-accent/35 p-4 transition-colors hover:border-primary/45 hover:bg-accent/55"
              >
                <p className="text-xs font-medium text-accent-foreground">Receita Realizada</p>
                <p className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                  {formatarMoedaBRL(dados.financeiro.receita_realizada)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  Instaladas no mês ({inteiro(dados.vendas.instaladas_mes)})
                </p>
              </Link>

              <Link
                href={hrefDashboard}
                className="group rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/35 hover:bg-muted/40"
              >
                <p className="text-xs font-medium text-muted-foreground">Receita Projetada</p>
                <p className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                  {formatarMoedaBRL(dados.financeiro.receita_projetada)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground">Ritmo de dias úteis do mês</p>
              </Link>

              <Link
                href={`/t/${slug}/comissao`}
                className="group rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/35 hover:bg-muted/40"
              >
                <p className="text-xs font-medium text-muted-foreground">Comissão Estimada</p>
                <p className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                  {formatarMoedaBRL(dados.financeiro.comissao_estimada)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  Proj.: {formatarMoedaBRL(dados.financeiro.projecao_comissao)}
                </p>
              </Link>

              <Link
                href={hrefDashboard}
                className="group rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/35 hover:bg-muted/40"
              >
                <p className="text-xs font-medium text-muted-foreground">Ticket Médio / Margem</p>
                <p className="mt-1.5 text-2xl font-semibold text-foreground tabular-nums">
                  {formatarMoedaBRL(dados.financeiro.ticket_medio)}
                </p>
                <p className="mt-1 text-xs text-muted-foreground tabular-nums">
                  Margem: {formatarMoedaBRL(dados.financeiro.margem_estimada)} (
                  {dados.financeiro.margem_percentual.toFixed(1)}%)
                </p>
              </Link>
            </div>
          )}
        </section>
      ) : null}

      {/* BLOCOS OPERACIONAIS: Vendas, Auditoria e Esteira */}
      <section aria-labelledby="cockpit-operacional-titulo" className="flex flex-col gap-2.5">
        <div className="flex items-center gap-2">
          <TrendingUp className="size-4 text-primary" aria-hidden="true" />
          <h2
            id="cockpit-operacional-titulo"
            className="text-xs font-semibold tracking-wider text-muted-foreground uppercase"
          >
            Operação do Mês
          </h2>
        </div>

        {carregando ? (
          <div className="grid gap-4 lg:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-52 rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            {/* Bloco Vendas (Operacional) */}
            <div className="flex flex-col justify-between rounded-lg border border-border bg-card p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-md bg-accent text-accent-foreground">
                      <ShoppingCart className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Vendas</h3>
                      <p className="text-xs text-muted-foreground">Desempenho operacional</p>
                    </div>
                  </div>
                  <Badge tom="marca">{dados.vendas.taxa_conversao.toFixed(1)}% conv.</Badge>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-3">
                  <div className="rounded-md bg-muted/60 px-3 py-2.5">
                    <dt className="text-xs text-muted-foreground">Registradas no mês</dt>
                    <dd className="mt-0.5 text-2xl font-semibold text-foreground tabular-nums">
                      {inteiro(dados.vendas.registradas_mes)}
                    </dd>
                  </div>
                  <div className="rounded-md bg-muted/60 px-3 py-2.5">
                    <dt className="text-xs text-muted-foreground">Instaladas no mês</dt>
                    <dd className="mt-0.5 text-2xl font-semibold text-success tabular-nums">
                      {inteiro(dados.vendas.instaladas_mes)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Taxa de conversão</span>
                    <span className="font-medium text-foreground tabular-nums">
                      {dados.vendas.taxa_conversao.toFixed(1)}%
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${Math.min(100, Math.max(0, dados.vendas.taxa_conversao))}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                <Link
                  href={hrefVendas}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  {podeVerEquipe ? "Abrir Visão de Equipe" : "Abrir Minhas Vendas"}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
                <Link
                  href={hrefDashboard}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Dashboard
                </Link>
              </div>
            </div>

            {/* Bloco Auditoria */}
            <div className="flex flex-col justify-between rounded-lg border border-border bg-card p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-md bg-accent text-accent-foreground">
                      <ClipboardCheck className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Auditoria</h3>
                      <p className="text-xs text-muted-foreground">Fila e cadastros do mês</p>
                    </div>
                  </div>
                  {dados.auditoria.fila_tratamento > 0 ? (
                    <Badge tom="alerta">{inteiro(dados.auditoria.fila_tratamento)} na fila</Badge>
                  ) : (
                    <Badge tom="positivo">Fila zerada</Badge>
                  )}
                </div>

                <dl className="mt-4 flex flex-col gap-2">
                  <div className="flex items-center justify-between rounded-md bg-muted/60 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">Na fila de tratamento</dt>
                    <dd className="text-base font-semibold text-foreground tabular-nums">
                      {inteiro(dados.auditoria.fila_tratamento)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-md bg-muted/60 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">Tratadas / cadastradas no mês</dt>
                    <dd className="text-base font-semibold text-success tabular-nums">
                      {inteiro(dados.auditoria.tratadas_mes)}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between rounded-md bg-muted/60 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">Pendências / sem tratamento</dt>
                    <dd
                      className={cn(
                        "text-base font-semibold tabular-nums",
                        dados.auditoria.pendencias > 0 ? "text-warning" : "text-foreground",
                      )}
                    >
                      {inteiro(dados.auditoria.pendencias)}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 border-t border-border pt-3">
                <Link
                  href={`/t/${slug}/auditoria`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Abrir Auditoria
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>

            {/* Bloco Esteira */}
            <div className="flex flex-col justify-between rounded-lg border border-border bg-card p-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="flex size-8 items-center justify-center rounded-md bg-accent text-accent-foreground">
                      <Workflow className="size-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold text-foreground">Esteira</h3>
                      <p className="text-xs text-muted-foreground">Status operacional dos pedidos</p>
                    </div>
                  </div>
                  <Badge tom="neutro">{inteiro(dados.esteira.em_aberto)} em aberto</Badge>
                </div>

                <dl className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded-md bg-muted/60 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">Em aberto</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-foreground tabular-nums">
                      {inteiro(dados.esteira.em_aberto)}
                    </dd>
                  </div>
                  <div className="rounded-md bg-muted/60 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">Pendentes</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-warning tabular-nums">
                      {inteiro(dados.esteira.pendentes)}
                    </dd>
                  </div>
                  <div className="rounded-md bg-muted/60 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">Agendados</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-foreground tabular-nums">
                      {inteiro(dados.esteira.agendados)}
                    </dd>
                  </div>
                  <div className="rounded-md bg-muted/60 px-3 py-2">
                    <dt className="text-xs text-muted-foreground">Instalados no mês</dt>
                    <dd className="mt-0.5 text-lg font-semibold text-success tabular-nums">
                      {inteiro(dados.esteira.instalados_mes)}
                    </dd>
                  </div>
                </dl>

                <div className="mt-2 flex items-center justify-between rounded-md border border-border/70 px-3 py-1.5 text-xs">
                  <span className="text-muted-foreground">Cancelados no mês</span>
                  <span className="font-semibold text-destructive tabular-nums">
                    {inteiro(dados.esteira.cancelados_mes)}
                  </span>
                </div>
              </div>

              <div className="mt-4 border-t border-border pt-3">
                <Link
                  href={`/t/${slug}/esteira`}
                  className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                >
                  Abrir Esteira
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
