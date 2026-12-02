"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  cancelarConsultaStatusPap,
  cancelarNioReagendamento,
  enviarLembreteInstalacao,
  enviarRelatorioPendenciaCliente,
  iniciarConsultaStatusPap,
  iniciarNioReagendamentoMassa,
  salvarConfigEsteira,
  type EstadoAcaoEsteira,
} from "@/lib/acoes-esteira";
import type { ConfigEsteira, JobStatusEsteira } from "@/lib/esteira-modelos";

const INICIAL: EstadoAcaoEsteira = {};

type Props = {
  slug: string;
  aba: string;
  buscaInicial?: string;
  config?: ConfigEsteira | null;
  statusPap?: JobStatusEsteira | null;
  statusNio?: JobStatusEsteira | null;
};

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
        {estado.detalhe || "Ação concluída."}
      </p>
    );
  }
  return null;
}

export function BarraAcoesEsteira({
  slug,
  aba,
  buscaInicial = "",
  config,
  statusPap,
  statusNio,
}: Props) {
  const router = useRouter();
  const [busca, setBusca] = useState(buscaInicial);
  const [menuAberto, setMenuAberto] = useState(false);
  const [modalConfig, setModalConfig] = useState(false);
  const [modalLembrete, setModalLembrete] = useState(false);

  const [estConsulta, acaoConsulta, pendConsulta] = useActionState(
    iniciarConsultaStatusPap,
    INICIAL,
  );
  const [estCancelConsulta, acaoCancelConsulta, pendCancelConsulta] = useActionState(
    cancelarConsultaStatusPap,
    INICIAL,
  );
  const [estNio, acaoNio, pendNio] = useActionState(iniciarNioReagendamentoMassa, INICIAL);
  const [estCancelNio, acaoCancelNio, pendCancelNio] = useActionState(
    cancelarNioReagendamento,
    INICIAL,
  );
  const [estConfig, acaoConfig, pendConfig] = useActionState(salvarConfigEsteira, INICIAL);
  const [estLembrete, acaoLembrete, pendLembrete] = useActionState(
    enviarLembreteInstalacao,
    INICIAL,
  );
  const [estPendCli, acaoPendCli, pendPendCli] = useActionState(
    enviarRelatorioPendenciaCliente,
    INICIAL,
  );

  function aplicarBusca() {
    const params = new URLSearchParams();
    if (aba && aba !== "todos") params.set("aba", aba);
    if (busca.trim()) params.set("q", busca.trim());
    const qs = params.toString();
    router.push(`/t/${slug}/esteira${qs ? `?${qs}` : ""}`);
  }

  function baixarExport(tipo: "exportar-agendamentos" | "exportar-agendados-pendentes") {
    window.open(`/t/${slug}/esteira/exportar?tipo=${tipo}`, "_blank");
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex min-w-[12rem] flex-1 items-center gap-2 sm:max-w-xs">
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && aplicarBusca()}
            placeholder="CPF ou OS…"
            aria-label="Buscar por CPF ou OS"
            className="h-9"
          />
          <Button type="button" tamanho="pequeno" onClick={aplicarBusca}>
            Buscar
          </Button>
        </div>

        <form action={acaoConsulta}>
          <input type="hidden" name="slug" value={slug} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendConsulta}>
            Consultar PAP
          </Button>
        </form>
        <form action={acaoCancelConsulta}>
          <input type="hidden" name="slug" value={slug} />
          <Button
            type="submit"
            tamanho="pequeno"
            variante="contorno"
            disabled={pendCancelConsulta}
          >
            Cancelar PAP
          </Button>
        </form>
        {statusPap?.status ? (
          <span className="rounded-md bg-muted px-2 py-1 text-xs">{statusPap.status}</span>
        ) : null}

        <form action={acaoNio}>
          <input type="hidden" name="slug" value={slug} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendNio}>
            Nio 7029
          </Button>
        </form>
        <form action={acaoCancelNio}>
          <input type="hidden" name="slug" value={slug} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendCancelNio}>
            Cancelar Nio
          </Button>
        </form>
        {statusNio?.status ? (
          <span className="rounded-md bg-muted px-2 py-1 text-xs">{statusNio.status}</span>
        ) : null}

        <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => router.refresh()}>
          Recarregar
        </Button>

        <div className="relative">
          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            aria-expanded={menuAberto}
            onClick={() => setMenuAberto((v) => !v)}
          >
            Opções
          </Button>
          {menuAberto ? (
            <div className="absolute right-0 z-20 mt-1 min-w-[14rem] rounded-xl border border-border bg-card p-1 shadow-md">
              <button
                type="button"
                className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  setModalConfig(true);
                  setMenuAberto(false);
                }}
              >
                WPP BackOffice
              </button>
              <button
                type="button"
                className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  setModalLembrete(true);
                  setMenuAberto(false);
                }}
              >
                Lembrete instalação
              </button>
              <form action={acaoPendCli}>
                <input type="hidden" name="slug" value={slug} />
                <button
                  type="submit"
                  className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted disabled:opacity-50"
                  disabled={pendPendCli}
                >
                  Pend. Cliente (WPP)
                </button>
              </form>
              <button
                type="button"
                className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  baixarExport("exportar-agendamentos");
                  setMenuAberto(false);
                }}
              >
                Exportar hoje
              </button>
              <button
                type="button"
                className="block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => {
                  baixarExport("exportar-agendados-pendentes");
                  setMenuAberto(false);
                }}
              >
                Agendados e Pendentes
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <Feedback estado={estConsulta} />
      <Feedback estado={estCancelConsulta} />
      <Feedback estado={estNio} />
      <Feedback estado={estCancelNio} />
      <Feedback estado={estPendCli} />

      {modalConfig ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-lg">
            <h2 className="text-base font-semibold">WhatsApp BackOffice — pendência cliente</h2>
            <form action={acaoConfig} className="mt-4 flex flex-col gap-3">
              <input type="hidden" name="slug" value={slug} />
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Telefone BackOffice</span>
                <Input
                  name="whatsapp_backoffice"
                  defaultValue={config?.whatsapp_backoffice ?? ""}
                  placeholder="5511…"
                />
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  name="relatorio_pendencia_cliente_ativo"
                  defaultChecked={Boolean(config?.relatorio_pendencia_cliente_ativo)}
                />
                Relatório pendências CLIENTE ativo
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-muted-foreground">Horário 1</span>
                  <Input
                    name="horario_1"
                    defaultValue={config?.relatorio_pendencia_cliente_horario_1 ?? "12:00"}
                  />
                </label>
                <label className="flex flex-col gap-1 text-sm">
                  <span className="text-muted-foreground">Horário 2</span>
                  <Input
                    name="horario_2"
                    defaultValue={config?.relatorio_pendencia_cliente_horario_2 ?? "18:00"}
                  />
                </label>
              </div>
              <Feedback estado={estConfig} />
              <div className="flex justify-end gap-2">
                <Button type="button" variante="contorno" onClick={() => setModalConfig(false)}>
                  Fechar
                </Button>
                <Button type="submit" disabled={pendConfig}>
                  {pendConfig ? "Salvando…" : "Salvar"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {modalLembrete ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-lg">
            <h2 className="text-base font-semibold">Enviar lembrete WhatsApp</h2>
            <form action={acaoLembrete} className="mt-4 flex flex-col gap-3">
              <input type="hidden" name="slug" value={slug} />
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Data do agendamento</span>
                <Input type="date" name="data" required />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Turno</span>
                <select
                  name="turno"
                  className="h-10 rounded-lg border border-border bg-background px-3"
                  defaultValue=""
                >
                  <option value="">Todos</option>
                  <option value="MANHA">Manhã</option>
                  <option value="TARDE">Tarde</option>
                </select>
              </label>
              <Feedback estado={estLembrete} />
              <div className="flex justify-end gap-2">
                <Button type="button" variante="contorno" onClick={() => setModalLembrete(false)}>
                  Fechar
                </Button>
                <Button type="submit" disabled={pendLembrete}>
                  {pendLembrete ? "Enviando…" : "Enviar"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
