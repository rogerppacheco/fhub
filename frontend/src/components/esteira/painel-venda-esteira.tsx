"use client";

import Link from "next/link";
import { useActionState } from "react";

import { atualizarStatusEsteira, type EstadoAcaoEsteira } from "@/lib/acoes-esteira";
import {
  formatarData,
  nomeMotivoPendencia,
  nomeStatusEsteira,
  type VendaFilaEsteira,
} from "@/lib/esteira-modelos";
import type { VendaResumo } from "@/lib/vendas-modelos";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Props = {
  slug: string;
  venda: VendaResumo & VendaFilaEsteira;
  statusOpcoes: Array<{ id: number; nome: string }>;
  motivosOpcoes: Array<{ id: number; nome: string }>;
};

const INICIAL: EstadoAcaoEsteira = {};

export function PainelVendaEsteira({ slug, venda, statusOpcoes, motivosOpcoes }: Props) {
  const [estado, acao, pendente] = useActionState(atualizarStatusEsteira, INICIAL);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-muted-foreground">
            <Link href={`/t/${slug}/esteira`} className="hover:underline">
              Esteira
            </Link>
            {" / "}
            #{venda.id}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">
            {venda.cliente_nome_razao_social || `Venda #${venda.id}`}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            OS {venda.ordem_servico || "—"} · {venda.vendedor_nome || "Sem vendedor"} ·{" "}
            {nomeStatusEsteira(venda)}
          </p>
        </div>
        <Button asChild variante="contorno" tamanho="pequeno">
          <Link href={`/t/${slug}/vendas/${venda.id}`}>Abrir venda</Link>
        </Button>
      </div>

      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4">
          <dt className="text-sm text-muted-foreground">Status esteira</dt>
          <dd className="mt-1 font-medium">{nomeStatusEsteira(venda)}</dd>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <dt className="text-sm text-muted-foreground">Motivo pendência</dt>
          <dd className="mt-1 font-medium">{nomeMotivoPendencia(venda)}</dd>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <dt className="text-sm text-muted-foreground">Agendamento</dt>
          <dd className="mt-1 font-medium">
            {formatarData(venda.data_agendamento)}
            {venda.periodo_agendamento ? ` · ${venda.periodo_agendamento}` : ""}
          </dd>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <dt className="text-sm text-muted-foreground">Contato</dt>
          <dd className="mt-1 font-medium">{venda.telefone1 || "—"}</dd>
        </div>
      </dl>

      <form action={acao} className="flex flex-col gap-4 rounded-2xl border border-border bg-card p-5">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={venda.id} />
        <h2 className="text-base font-semibold">Atualizar esteira</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted-foreground">Novo status</span>
            <select
              name="status_esteira"
              defaultValue={venda.status_esteira?.id ?? ""}
              className="h-10 rounded-lg border border-border bg-background px-3"
            >
              <option value="">Manter atual</option>
              {statusOpcoes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted-foreground">Motivo de pendência</span>
            <select
              name="motivo_pendencia"
              defaultValue={venda.motivo_pendencia?.id ?? ""}
              className="h-10 rounded-lg border border-border bg-background px-3"
            >
              <option value="">Manter / limpar via API</option>
              {motivosOpcoes.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted-foreground">Data de agendamento</span>
            <Input
              type="date"
              name="data_agendamento"
              defaultValue={venda.data_agendamento ?? ""}
            />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted-foreground">Período</span>
            <select
              name="periodo_agendamento"
              defaultValue={venda.periodo_agendamento ?? ""}
              className="h-10 rounded-lg border border-border bg-background px-3"
            >
              <option value="">—</option>
              <option value="MANHA">Manhã</option>
              <option value="TARDE">Tarde</option>
            </select>
          </label>
        </div>
        {estado.erro ? (
          <p role="alert" className="text-sm text-destructive">
            {estado.erro}
          </p>
        ) : null}
        {estado.ok ? (
          <p role="status" className="text-sm text-muted-foreground">
            Esteira atualizada.
          </p>
        ) : null}
        <div>
          <Button type="submit" disabled={pendente}>
            {pendente ? "Salvando…" : "Salvar alterações"}
          </Button>
        </div>
      </form>
    </div>
  );
}
