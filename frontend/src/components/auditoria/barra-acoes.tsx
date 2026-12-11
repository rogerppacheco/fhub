"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";

import { PapOnlineAuditoria } from "@/components/auditoria/pap-online";
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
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
    <div className="flex min-w-0 flex-1 flex-col items-stretch gap-2">
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        <PapOnlineAuditoria slug={slug} />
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
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          onClick={() => router.refresh()}
        >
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

      <ModalPadrao
        aberto={modalExport !== null}
        onAbertoChange={(aberto) => {
          if (!aberto) setModalExport(null);
        }}
        titulo={modalExport === "ajuda-gc" ? "Export — Ajuda GC" : "Relatório — Sem SLOT"}
        subtitulo="Informe o período para baixar o Excel."
        rotuloAcao="Baixar Excel"
        acaoDesabilitada={!di || !df || modalExport === null}
        onAcao={() => {
          if (modalExport) exportarPeriodo(modalExport);
        }}
      >
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Data início</span>
            <Input type="date" value={di} onChange={(e) => setDi(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Data fim</span>
            <Input type="date" value={df} onChange={(e) => setDf(e.target.value)} />
          </label>
        </div>
      </ModalPadrao>
    </div>
  );
}
