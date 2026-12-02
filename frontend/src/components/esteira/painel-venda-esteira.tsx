"use client";

import Link from "next/link";
import { useActionState } from "react";

import {
  atualizarStatusEsteira,
  enviarPossoAntecipar,
  enviarPossoReagendar,
  nioReagendamentoUnitario,
  type EstadoAcaoEsteira,
} from "@/lib/acoes-esteira";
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
  statusAgendamentoOpcoes?: Array<{ id: number; nome: string }>;
};

const INICIAL: EstadoAcaoEsteira = {};

function Feedback({ estado }: { estado: EstadoAcaoEsteira }) {
  if (estado.erro) {
    return (
      <p role="alert" className="text-sm text-destructive">
        {estado.erro}
      </p>
    );
  }
  if (estado.ok) {
    return (
      <p role="status" className="text-sm text-muted-foreground">
        {estado.detalhe || "Concluído."}
      </p>
    );
  }
  return null;
}

export function PainelVendaEsteira({
  slug,
  venda,
  statusOpcoes,
  motivosOpcoes,
  statusAgendamentoOpcoes = [],
}: Props) {
  const [estado, acao, pendente] = useActionState(atualizarStatusEsteira, INICIAL);
  const [estAnt, acaoAnt, pendAnt] = useActionState(enviarPossoAntecipar, INICIAL);
  const [estReag, acaoReag, pendReag] = useActionState(enviarPossoReagendar, INICIAL);
  const [estNio, acaoNio, pendNio] = useActionState(nioReagendamentoUnitario, INICIAL);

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
        <div className="flex flex-wrap gap-2">
          <form action={acaoAnt}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="venda_id" value={venda.id} />
            <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendAnt}>
              Posso antecipar?
            </Button>
          </form>
          <form action={acaoReag}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="venda_id" value={venda.id} />
            <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendReag}>
              Posso reagendar?
            </Button>
          </form>
          <form action={acaoNio}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="venda_id" value={venda.id} />
            <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendNio}>
              Nio unitário
            </Button>
          </form>
          <Button asChild variante="contorno" tamanho="pequeno">
            <Link href={`/t/${slug}/vendas/${venda.id}`}>Abrir venda</Link>
          </Button>
        </div>
      </div>

      <Feedback estado={estAnt} />
      <Feedback estado={estReag} />
      <Feedback estado={estNio} />

      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
        <div className="rounded-2xl border border-border bg-card p-4">
          <dt className="text-sm text-muted-foreground">Retorno reagendar cliente</dt>
          <dd className="mt-1 font-medium">{venda.cliente_reagendar_status || "—"}</dd>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4">
          <dt className="text-sm text-muted-foreground">Instalação</dt>
          <dd className="mt-1 font-medium">{formatarData(venda.data_instalacao)}</dd>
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
          {statusAgendamentoOpcoes.length > 0 ? (
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-muted-foreground">Status do agendamento</span>
              <select
                name="status_agendamento"
                defaultValue={venda.status_agendamento?.id ?? ""}
                className="h-10 rounded-lg border border-border bg-background px-3"
              >
                <option value="">Manter</option>
                {statusAgendamentoOpcoes.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted-foreground">Data instalação (OSAB)</span>
            <Input type="date" name="data_instalacao" defaultValue={venda.data_instalacao ?? ""} />
          </label>
          <label className="flex flex-col gap-1.5 text-sm">
            <span className="text-muted-foreground">Antecipou?</span>
            <select name="antecipou" defaultValue="" className="h-10 rounded-lg border border-border bg-background px-3">
              <option value="">—</option>
              <option value="false">Não</option>
              <option value="true">Sim</option>
            </select>
          </label>
        </div>
        <Feedback estado={estado} />
        <div>
          <Button type="submit" disabled={pendente}>
            {pendente ? "Salvando…" : "Salvar alterações"}
          </Button>
        </div>
      </form>
    </div>
  );
}
