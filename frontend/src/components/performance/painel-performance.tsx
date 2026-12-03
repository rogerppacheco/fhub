"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, type FormEvent, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  enviarWhatsappPerformance,
  excluirRegraPerformance,
  historicoEnvioPerformance,
  listarRegrasPerformance,
  salvarRegraPerformance,
  type EstadoPerformance,
} from "@/lib/acoes-performance";

const INICIAL: EstadoPerformance = {};

const MAPA_EXCEL: Record<string, string> = {
  hoje: "HOJE",
  semana: "SEMANAL",
  mes: "MENSAL",
  gestao: "GESTAO",
};

type Props = {
  slug: string;
  aba: "hoje" | "semana" | "mes" | "gestao" | "atuacao";
  filtros: Record<string, string>;
  painel: Record<string, unknown> | null;
  atuacao: Record<string, unknown> | null;
};

function num(v: unknown) {
  return typeof v === "number" ? v : Number(v) || 0;
}

function Celula({ children }: { children: ReactNode }) {
  return <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{children}</td>;
}

function Cab({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <th className={`px-3 py-2 text-left text-xs font-medium text-muted-foreground ${className || ""}`}>
      {children}
    </th>
  );
}

export function PainelPerformance({ slug, aba, filtros, painel, atuacao }: Props) {
  const router = useRouter();
  const [painelRobo, setPainelRobo] = useState(false);
  const [painelWpp, setPainelWpp] = useState(false);
  const [estListar, acaoListar, pendListar] = useActionState(listarRegrasPerformance, INICIAL);
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(salvarRegraPerformance, INICIAL);
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirRegraPerformance, INICIAL);
  const [estHist, acaoHist, pendHist] = useActionState(historicoEnvioPerformance, INICIAL);
  const [estWpp, acaoWpp, pendWpp] = useActionState(enviarWhatsappPerformance, INICIAL);

  const totais = (painel?.totais || {}) as Record<string, unknown>;
  const periodo = (painel?.periodo || {}) as Record<string, unknown>;
  const podeExportar = Boolean(painel?.pode_exportar_excel);
  const supervisores = Array.isArray(painel?.supervisores)
    ? (painel!.supervisores as Array<{ id: number; nome?: string; username?: string }>)
    : [];
  const gestao = (painel?.gestao || {}) as Record<string, unknown>;
  const rowsGestao = Array.isArray(gestao.rows_vendedor)
    ? (gestao.rows_vendedor as Array<Record<string, unknown>>)
    : [];
  const labelsGestao = Array.isArray(gestao.labels)
    ? (gestao.labels as Array<{ label?: string; mes?: string }>)
    : [];

  function aplicarFiltros(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const q = new URLSearchParams();
    if (aba !== "hoje") q.set("aba", aba);
    for (const chave of [
      "canal",
      "cluster",
      "supervisor",
      "vendedor_ativo",
      "mes_referencia",
      "semana_segunda",
      "gestao_visao",
      "gestao_tipo",
    ]) {
      const v = String(fd.get(chave) || "").trim();
      if (v) q.set(chave, v);
    }
    const qs = q.toString();
    router.push(qs ? `/t/${slug}/performance?${qs}` : `/t/${slug}/performance`);
  }

  const excelPeriodo = MAPA_EXCEL[aba] || "HOJE";
  const excelQs = new URLSearchParams({ periodo: excelPeriodo });
  for (const [k, v] of Object.entries(filtros)) {
    if (v) excelQs.set(k, v);
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={aplicarFiltros} className="flex flex-wrap items-end gap-2 rounded-2xl border border-border bg-card p-3">
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground">Canal</span>
          <Input name="canal" defaultValue={filtros.canal || ""} className="h-9 w-28" />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground">Cluster</span>
          <Input name="cluster" defaultValue={filtros.cluster || ""} className="h-9 w-28" />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground">Supervisor</span>
          <select
            name="supervisor"
            defaultValue={filtros.supervisor || ""}
            className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
          >
            <option value="">Todos</option>
            {supervisores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome || s.username || s.id}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground">Vendedor ativo</span>
          <select
            name="vendedor_ativo"
            defaultValue={filtros.vendedor_ativo || ""}
            className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
          >
            <option value="">Padrão</option>
            <option value="1">Somente ativos</option>
            <option value="0">Incluir inativos</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground">Mês ref. (AAAA-MM)</span>
          <Input
            name="mes_referencia"
            defaultValue={filtros.mes_referencia || String(periodo.mes_referencia || "")}
            className="h-9 w-32"
            placeholder="2026-12"
          />
        </label>
        <label className="flex flex-col gap-1 text-xs">
          <span className="text-muted-foreground">Semana (2ª)</span>
          <Input
            name="semana_segunda"
            type="date"
            defaultValue={filtros.semana_segunda || String(periodo.semana_segunda || "")}
            className="h-9 w-40"
          />
        </label>
        {aba === "gestao" ? (
          <>
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">Visão</span>
              <select
                name="gestao_visao"
                defaultValue={filtros.gestao_visao || "VENDEDOR"}
                className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
              >
                <option value="VENDEDOR">Vendedor</option>
                <option value="CANAL_CLUSTER">Canal/Cluster</option>
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">Tipo</span>
              <select
                name="gestao_tipo"
                defaultValue={filtros.gestao_tipo || "BRUTA"}
                className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
              >
                <option value="BRUTA">Bruta</option>
                <option value="INSTALADA">Instalada</option>
              </select>
            </label>
          </>
        ) : null}
        <Button type="submit" tamanho="pequeno">
          Filtrar
        </Button>
      </form>

      <div className="flex flex-wrap gap-2">
        {aba !== "atuacao" && podeExportar ? (
          <Link
            href={`/t/${slug}/performance/exportar?${excelQs.toString()}`}
            className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted"
          >
            Excel
          </Link>
        ) : null}
        {aba === "atuacao" ? (
          <Link
            href={`/t/${slug}/performance/exportar-atuacao`}
            className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted"
          >
            Excel atuação
          </Link>
        ) : null}
        <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setPainelWpp((v) => !v)}>
          WPP
        </Button>
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          onClick={() => {
            setPainelRobo((v) => !v);
          }}
        >
          Robô
        </Button>
      </div>

      {painel?.aviso ? (
        <p role="status" className="text-sm text-muted-foreground">
          {String(painel.aviso)}
        </p>
      ) : null}

      {aba !== "atuacao" && aba !== "gestao" ? (
        <dl className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-4">
            <dt className="text-sm text-muted-foreground">Total {aba}</dt>
            <dd className="mt-1 text-lg font-semibold">{String(totais[aba] ?? "—")}</dd>
          </div>
          <div className="rounded-2xl border border-border bg-card p-4">
            <dt className="text-sm text-muted-foreground">DVU {aba}</dt>
            <dd className="mt-1 text-lg font-semibold">
              {String(totais[`dvu_${aba === "semana" ? "semana" : aba === "mes" ? "mes" : "hoje"}`] ?? "—")}
            </dd>
          </div>
          <div className="rounded-2xl border border-border bg-card p-4">
            <dt className="text-sm text-muted-foreground">DVU M-1</dt>
            <dd className="mt-1 text-lg font-semibold">{String(totais.dvu_m1 ?? "—")}</dd>
          </div>
        </dl>
      ) : null}

      {aba === "hoje" ? <TabelaHoje itens={(painel?.hoje as Array<Record<string, unknown>>) || []} /> : null}
      {aba === "semana" ? <TabelaSemana itens={(painel?.semana as Array<Record<string, unknown>>) || []} /> : null}
      {aba === "mes" ? <TabelaMes itens={(painel?.mes as Array<Record<string, unknown>>) || []} /> : null}
      {aba === "gestao" ? <TabelaGestao itens={rowsGestao} labels={labelsGestao} /> : null}
      {aba === "atuacao" ? <TabelaAtuacao payload={atuacao} /> : null}

      {painelWpp ? (
        <form action={acaoWpp} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
          <h2 className="text-sm font-semibold">Enviar imagem WhatsApp</h2>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="tipo" value={excelPeriodo === "GESTAO" ? "HOJE" : excelPeriodo} />
          <input type="hidden" name="canal" value={filtros.canal || ""} />
          <input type="hidden" name="cluster" value={filtros.cluster || ""} />
          <input type="hidden" name="mes_referencia" value={filtros.mes_referencia || ""} />
          <input type="hidden" name="semana_segunda" value={filtros.semana_segunda || ""} />
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Chat ID / telefone (vírgula)</span>
            <Input name="chat_id" required placeholder="grupo ou número" />
          </label>
          <Button type="submit" disabled={pendWpp}>
            {pendWpp ? "Enviando…" : "Gerar e enviar"}
          </Button>
          {estWpp.erro ? <p className="text-sm text-destructive">{estWpp.erro}</p> : null}
          {estWpp.ok ? <p className="text-sm text-muted-foreground">{estWpp.detalhe}</p> : null}
        </form>
      ) : null}

      {painelRobo ? (
        <div className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-4">
          <div className="flex flex-wrap gap-2">
            <form action={acaoListar}>
              <input type="hidden" name="slug" value={slug} />
              <Button type="submit" tamanho="pequeno" disabled={pendListar}>
                {pendListar ? "…" : "Regras ativas"}
              </Button>
            </form>
            <form action={acaoHist}>
              <input type="hidden" name="slug" value={slug} />
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendHist}>
                {pendHist ? "…" : "Histórico hoje"}
              </Button>
            </form>
          </div>
          {estListar.erro || estSalvar.erro || estExcluir.erro || estHist.erro ? (
            <p className="text-sm text-destructive">
              {estListar.erro || estSalvar.erro || estExcluir.erro || estHist.erro}
            </p>
          ) : null}
          {estSalvar.ok || estExcluir.ok ? (
            <p className="text-sm text-muted-foreground">{estSalvar.detalhe || estExcluir.detalhe}</p>
          ) : null}

          {(estListar.regras || []).length > 0 ? (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {(estListar.regras || []).map((r) => (
                <li key={String(r.id)} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
                  <span>
                    <strong>{String(r.nome)}</strong> · {String(r.tipo)} · {String(r.tipo_relatorio)} · pri{" "}
                    {String(r.prioridade)} {r.ativo ? "" : "(inativa)"}
                  </span>
                  <form action={acaoExcluir}>
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="id" value={String(r.id)} />
                    <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendExcluir}>
                      Excluir
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          ) : null}

          {(estHist.historico || []).length > 0 ? (
            <ul className="divide-y divide-border rounded-xl border border-border">
              {(estHist.historico || []).map((h) => (
                <li key={String(h.id)} className="flex justify-between gap-2 px-3 py-2 text-sm">
                  <span>
                    {String(h.regra_nome)} · {h.sucesso ? "OK" : "Falha"} · {String(h.sucessos)}/
                    {String(h.total_destinos)}
                  </span>
                  <span className="text-muted-foreground">{String(h.data_hora || "")}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <form action={acaoSalvar} className="grid gap-2 sm:grid-cols-2">
            <h3 className="sm:col-span-2 text-sm font-semibold">Nova regra</h3>
            <input type="hidden" name="slug" value={slug} />
            <Input name="nome" placeholder="Nome" required />
            <Input name="prioridade" type="number" min={1} defaultValue={1} required />
            <select name="tipo" defaultValue="HORARIO" className="h-11 rounded-lg border border-border bg-background px-2 text-sm">
              <option value="HORARIO">Diário</option>
              <option value="SEMANAL">Semanal</option>
            </select>
            <select name="tipo_relatorio" defaultValue="HOJE" className="h-11 rounded-lg border border-border bg-background px-2 text-sm">
              <option value="HOJE">Hoje</option>
              <option value="SEMANAL">Semanal</option>
              <option value="MENSAL">Mensal</option>
            </select>
            <select name="canal_alvo" defaultValue="TODOS" className="h-11 rounded-lg border border-border bg-background px-2 text-sm">
              <option value="TODOS">Todos canais</option>
              <option value="PAP">PAP</option>
              <option value="DIGITAL">Digital</option>
              <option value="RECEPTIVO">Receptivo</option>
              <option value="PARCEIRO">Parceiro</option>
            </select>
            <Input name="cluster_alvo" placeholder="Cluster alvo (opcional)" />
            <Input name="destinatarios" placeholder="Destinatários (IDs/tels)" required className="sm:col-span-2" />
            <select name="modo_envio" defaultValue="INTERVALO" className="h-11 rounded-lg border border-border bg-background px-2 text-sm">
              <option value="INTERVALO">Intervalo</option>
              <option value="ESPECIFICO">Horários específicos</option>
            </select>
            <Input name="intervalo_minutos" type="number" defaultValue={60} placeholder="Intervalo min" />
            <Input name="hora_fim" type="number" defaultValue={19} placeholder="Hora fim" />
            <Input name="horarios_especificos" placeholder="Horários HH:MM, vírgula" />
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="ativo" value="1" defaultChecked />
              Ativa
            </label>
            <Button type="submit" disabled={pendSalvar} className="sm:col-span-2">
              {pendSalvar ? "Salvando…" : "Salvar regra"}
            </Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}

function TabelaHoje({ itens }: { itens: Array<Record<string, unknown>> }) {
  if (!itens.length) {
    return <p className="text-sm text-muted-foreground">Sem vendas hoje neste filtro.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[40rem] text-sm">
        <thead className="border-b border-border bg-muted/40">
          <tr>
            <Cab>Vendedor</Cab>
            <Cab>Canal</Cab>
            <Cab>Cluster</Cab>
            <Cab className="text-right">Total</Cab>
            <Cab className="text-right">CC</Cab>
            <Cab className="text-right">% CC</Cab>
            <Cab className="text-right">DVU</Cab>
            <Cab className="text-right">DVU M0</Cab>
            <Cab className="text-right">DVU M1</Cab>
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-card">
          {itens.map((r, i) => (
            <tr key={String(r.vendedor ?? i)}>
              <td className="px-3 py-2 font-medium">{String(r.vendedor)}</td>
              <td className="px-3 py-2">{String(r.canal || "—")}</td>
              <td className="px-3 py-2">{String(r.cluster || "—")}</td>
              <Celula>{num(r.total)}</Celula>
              <Celula>{num(r.cc)}</Celula>
              <Celula>{num(r.pct_cc)}</Celula>
              <Celula>{num(r.dvu_hoje)}</Celula>
              <Celula>{num(r.dvu_m0)}</Celula>
              <Celula>{num(r.dvu_m1)}</Celula>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabelaSemana({ itens }: { itens: Array<Record<string, unknown>> }) {
  if (!itens.length) {
    return <p className="text-sm text-muted-foreground">Sem vendas na semana neste filtro.</p>;
  }
  const dias = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[48rem] text-sm">
        <thead className="border-b border-border bg-muted/40">
          <tr>
            <Cab>Vendedor</Cab>
            <Cab>Cluster</Cab>
            {dias.map((d) => (
              <Cab key={d} className="text-right">
                {d}
              </Cab>
            ))}
            <Cab className="text-right">Total</Cab>
            <Cab className="text-right">% CC</Cab>
            <Cab className="text-right">DVU</Cab>
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-card">
          {itens.map((r, i) => {
            const arr = Array.isArray(r.dias) ? (r.dias as number[]) : [];
            return (
              <tr key={String(r.vendedor ?? i)}>
                <td className="px-3 py-2 font-medium">{String(r.vendedor)}</td>
                <td className="px-3 py-2">{String(r.cluster || "—")}</td>
                {dias.map((_, di) => (
                  <Celula key={di}>{num(arr[di])}</Celula>
                ))}
                <Celula>{num(r.total)}</Celula>
                <Celula>{num(r.pct_cc)}</Celula>
                <Celula>{num(r.dvu)}</Celula>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TabelaMes({ itens }: { itens: Array<Record<string, unknown>> }) {
  if (!itens.length) {
    return <p className="text-sm text-muted-foreground">Sem vendas no mês neste filtro.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[52rem] text-sm">
        <thead className="border-b border-border bg-muted/40">
          <tr>
            <Cab>Vendedor</Cab>
            <Cab>Cluster</Cab>
            <Cab className="text-right">Total</Cab>
            <Cab className="text-right">Inst.</Cab>
            <Cab className="text-right">Aprov.%</Cab>
            <Cab className="text-right">% CC</Cab>
            <Cab className="text-right">DVU</Cab>
            <Cab className="text-right">Pend</Cab>
            <Cab className="text-right">Agend</Cab>
            <Cab className="text-right">Canc</Cab>
            <Cab>Aval. cluster</Cab>
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-card">
          {itens.map((r, i) => (
            <tr key={String(r.vendedor ?? i)}>
              <td className="px-3 py-2 font-medium">{String(r.vendedor)}</td>
              <td className="px-3 py-2">{String(r.cluster || "—")}</td>
              <Celula>{num(r.total)}</Celula>
              <Celula>{num(r.instaladas)}</Celula>
              <Celula>{num(r.aproveitamento)}</Celula>
              <Celula>{num(r.pct_cc_total)}</Celula>
              <Celula>{num(r.dvu)}</Celula>
              <Celula>{num(r.pend)}</Celula>
              <Celula>{num(r.agend)}</Celula>
              <Celula>{num(r.canc)}</Celula>
              <td className="px-3 py-2 text-muted-foreground">{String(r.avaliacao_cluster || "—")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TabelaGestao({
  itens,
  labels,
}: {
  itens: Array<Record<string, unknown>>;
  labels: Array<{ label?: string; mes?: string }>;
}) {
  if (!itens.length) {
    return <p className="text-sm text-muted-foreground">Sem dados de gestão neste filtro.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[48rem] text-sm">
        <thead className="border-b border-border bg-muted/40">
          <tr>
            <Cab>Grupo</Cab>
            <Cab>Canal</Cab>
            <Cab>Cluster</Cab>
            <Cab className="text-right">Ref</Cab>
            <Cab className="text-right">Comp</Cab>
            <Cab className="text-right">Var%</Cab>
            <Cab className="text-right">Meta%</Cab>
            {labels.slice(0, 6).map((lb, i) => (
              <Cab key={i} className="text-right">
                {lb.label || lb.mes || `M-${i}`}
              </Cab>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-card">
          {itens.map((r, i) => {
            const serie = Array.isArray(r.serie) ? (r.serie as number[]) : [];
            return (
              <tr key={String(r.grupo ?? i)}>
                <td className="px-3 py-2 font-medium">{String(r.grupo)}</td>
                <td className="px-3 py-2">{String(r.canal || "—")}</td>
                <td className="px-3 py-2">{String(r.cluster || "—")}</td>
                <Celula>{num(r.ref_total)}</Celula>
                <Celula>{num(r.comp_total)}</Celula>
                <Celula>{num(r.var_pct)}</Celula>
                <Celula>{num(r.atingimento_meta)}</Celula>
                {labels.slice(0, 6).map((_, di) => (
                  <Celula key={di}>{num(serie[di])}</Celula>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function TabelaAtuacao({ payload }: { payload: Record<string, unknown> | null }) {
  if (!payload) {
    return <p className="text-sm text-muted-foreground">Atuação em campo indisponível.</p>;
  }
  const meses = Array.isArray(payload.meses) ? (payload.meses as string[]) : [];
  const dados = Array.isArray(payload.dados) ? (payload.dados as Array<Record<string, unknown>>) : [];
  if (!dados.length) {
    return <p className="text-sm text-muted-foreground">Sem atuação no período.</p>;
  }
  return (
    <div className="overflow-x-auto rounded-2xl border border-border">
      <table className="w-full min-w-[40rem] text-sm">
        <thead className="border-b border-border bg-muted/40">
          <tr>
            <Cab>UF</Cab>
            <Cab>Cidade</Cab>
            <Cab>Bairro</Cab>
            {meses.map((m) => (
              <Cab key={m} className="text-right">
                {m}
              </Cab>
            ))}
            <Cab className="text-right">Total 6m</Cab>
          </tr>
        </thead>
        <tbody className="divide-y divide-border bg-card">
          {dados.slice(0, 200).map((r, i) => (
            <tr key={i}>
              <td className="px-3 py-2">{String(r.estado || "—")}</td>
              <td className="px-3 py-2">{String(r.cidade || "—")}</td>
              <td className="px-3 py-2">{String(r.bairro || "—")}</td>
              {meses.map((_, mi) => (
                <Celula key={mi}>{num(r[`mes_${mi}`])}</Celula>
              ))}
              <Celula>{num(r.total_6m)}</Celula>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
