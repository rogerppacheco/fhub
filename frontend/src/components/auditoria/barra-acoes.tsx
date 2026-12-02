"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PapOnlineAuditoria } from "@/components/auditoria/pap-online";
import {
  sincronizarLigacoesLote,
  sincronizarVendasPap,
} from "@/lib/acoes-auditoria";
import { ACAO_INICIAL } from "@/lib/auditoria-modelos";

type Props = { slug: string; aba: string; statusAtual?: string };

export function BarraAcoesAuditoria({ slug, aba, statusAtual = "" }: Props) {
  const router = useRouter();
  const [estLote, acaoLote, pendLote] = useActionState(sincronizarLigacoesLote, ACAO_INICIAL);
  const [estPap, acaoPap, pendPap] = useActionState(sincronizarVendasPap, ACAO_INICIAL);
  const [modalExport, setModalExport] = useState<"sem-slot" | "ajuda-gc" | null>(null);
  const [di, setDi] = useState(() => new Date().toISOString().slice(0, 10));
  const [df, setDf] = useState(() => new Date().toISOString().slice(0, 10));

  function exportarListaExcel() {
    const params = new URLSearchParams({ tipo: "lista-excel" });
    if (statusAtual) params.set("status_tratamento_id", statusAtual);
    window.open(`/t/${slug}/auditoria/exportar?${params}`, "_blank");
  }

  function exportarPeriodo(tipo: "sem-slot" | "ajuda-gc") {
    if (!di || !df) return;
    const params = new URLSearchParams({
      tipo,
      data_inicio: di,
      data_fim: df,
    });
    if (tipo === "ajuda-gc") params.set("origem", "auditoria");
    window.open(`/t/${slug}/auditoria/exportar?${params}`, "_blank");
    setModalExport(null);
  }

  return (
    <div className="flex flex-col gap-3">
      <PapOnlineAuditoria slug={slug} />

      <div className="flex flex-wrap gap-2">
        <form action={acaoPap}>
          <input type="hidden" name="slug" value={slug} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendPap}>
            {pendPap ? "Sincronizando…" : "Sync vendas PAP (cruzar fila)"}
          </Button>
        </form>
        <form action={acaoLote}>
          <input type="hidden" name="slug" value={slug} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendLote}>
            {pendLote ? "Sincronizando…" : "Sync ligações (lote)"}
          </Button>
        </form>
        <Button type="button" tamanho="pequeno" variante="contorno" onClick={exportarListaExcel}>
          Exportar lista Excel
        </Button>
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          onClick={() => setModalExport("sem-slot")}
        >
          Relatório Sem SLOT
        </Button>
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          onClick={() => setModalExport("ajuda-gc")}
        >
          Export ajuda GC
        </Button>
        <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => router.refresh()}>
          Atualizar
        </Button>
        <span className="self-center text-xs text-muted-foreground">Aba: {aba}</span>
      </div>

      {estPap.erro || estLote.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {estPap.erro || estLote.erro}
        </p>
      ) : null}
      {estPap.ok || estLote.ok ? (
        <p role="status" className="text-sm text-muted-foreground">
          {estPap.detalhe || estLote.detalhe || "Sincronização solicitada."}
        </p>
      ) : null}

      {modalExport ? (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-lg">
            <h2 className="text-base font-semibold">
              {modalExport === "sem-slot" ? "Relatório — Sem SLOT" : "Export — Ajuda GC"}
            </h2>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Data início</span>
                <Input type="date" value={di} onChange={(e) => setDi(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-sm">
                <span className="text-muted-foreground">Data fim</span>
                <Input type="date" value={df} onChange={(e) => setDf(e.target.value)} />
              </label>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <Button type="button" variante="contorno" onClick={() => setModalExport(null)}>
                Cancelar
              </Button>
              <Button type="button" onClick={() => exportarPeriodo(modalExport)}>
                Baixar Excel
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
