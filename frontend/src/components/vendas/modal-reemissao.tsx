"use client";

import { useActionState, useEffect } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { duplicarVenda } from "@/lib/acoes-vendas";
import { ACAO_VENDA_INICIAL } from "@/lib/vendas-modelos";

type Props = {
  slug: string;
  vendaId: number;
  aberto: boolean;
  onFechar: () => void;
};

export function ModalReemissao({ slug, vendaId, aberto, onFechar }: Props) {
  const [estado, acao, pendente] = useActionState(duplicarVenda, ACAO_VENDA_INICIAL);

  useEffect(() => {
    if (estado.ok) onFechar();
  }, [estado.ok, onFechar]);

  if (!aberto) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-reemissao"
        className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-lg"
      >
        <h2 id="titulo-reemissao" className="text-base font-semibold">
          Reemissão de venda #{vendaId}
        </h2>
        <form action={acao} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="id_venda" value={vendaId} />
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Nova O.S.</span>
            <Input name="ordem_servico" required placeholder="08907507 ou 4-212051254235" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Data agendamento</span>
            <Input type="date" name="data_agendamento" required />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Turno</span>
            <select
              name="periodo_agendamento"
              required
              className="h-10 rounded-lg border border-border bg-background px-3"
            >
              <option value="MANHA">Manhã</option>
              <option value="TARDE">Tarde</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Observação</span>
            <textarea
              name="observacoes"
              rows={2}
              className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="enviar_whatsapp" value="true" defaultChecked />
            Enviar WhatsApp ao vendedor
          </label>
          {estado.erro ? (
            <p role="alert" className="text-sm text-destructive">
              {estado.erro}
            </p>
          ) : null}
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variante="contorno" onClick={onFechar}>
              Cancelar
            </Button>
            <Button type="submit" disabled={pendente}>
              {pendente ? "Confirmando…" : "Confirmar reemissão"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
