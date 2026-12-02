"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { enviarSemSlot } from "@/lib/acoes-auditoria";
import { ACAO_INICIAL } from "@/lib/auditoria-modelos";

type Props = {
  slug: string;
  vendaId: number;
  uf?: string | null;
  telefone?: string | null;
  aberto: boolean;
  onFechar: () => void;
};

export function ModalSemSlot({ slug, vendaId, uf, telefone, aberto, onFechar }: Props) {
  const [estado, acao, pendente] = useActionState(enviarSemSlot, ACAO_INICIAL);
  const [dataDesejada, setDataDesejada] = useState("");
  const [turno, setTurno] = useState("MANHA");

  if (!aberto) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-sem-slot"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-5 shadow-lg"
      >
        <h2 id="titulo-sem-slot" className="text-base font-semibold">
          Sem SLOT — agenda disponível não atende
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Envia print do PAP + data/turno desejados ao GC e destinos configurados. A venda precisa
          estar CADASTRADA.
        </p>

        <form action={acao} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="venda_id" value={vendaId} />
          <input type="hidden" name="uf" value={(uf || "").toUpperCase()} />
          <input type="hidden" name="telefone_contato" value={telefone || ""} />

          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Data desejada pelo cliente</span>
            <Input
              type="date"
              name="data_desejada_cliente"
              required
              value={dataDesejada}
              onChange={(e) => setDataDesejada(e.target.value)}
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Turno desejado</span>
            <select
              name="turno_desejado_cliente"
              value={turno}
              onChange={(e) => setTurno(e.target.value)}
              className="h-10 rounded-lg border border-border bg-background px-3"
              required
            >
              <option value="MANHA">Manhã</option>
              <option value="TARDE">Tarde</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Print do PAP (JPG/PNG/WEBP ≤ 6 MB)</span>
            <Input type="file" name="imagem" accept="image/jpeg,image/png,image/webp" required />
          </label>

          {estado.erro ? (
            <p role="alert" className="text-sm text-destructive">
              {estado.erro}
            </p>
          ) : null}
          {estado.ok ? (
            <p role="status" className="text-sm text-muted-foreground">
              {estado.detalhe || "Enviado."}
            </p>
          ) : null}

          <div className="mt-2 flex flex-wrap justify-end gap-2">
            <Button type="button" variante="contorno" onClick={onFechar}>
              Fechar
            </Button>
            <Button type="submit" disabled={pendente}>
              {pendente ? "Enviando…" : "Enviar Sem SLOT"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
