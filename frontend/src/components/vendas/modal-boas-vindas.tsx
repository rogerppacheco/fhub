"use client";

import { useActionState, useEffect } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { enviarBoasVindas } from "@/lib/acoes-vendas";
import { ACAO_VENDA_INICIAL } from "@/lib/vendas-modelos";

type Props = { slug: string; aberto: boolean; onFechar: () => void };

export function ModalBoasVindas({ slug, aberto, onFechar }: Props) {
  const [estado, acao, pendente] = useActionState(enviarBoasVindas, ACAO_VENDA_INICIAL);

  useEffect(() => {
    if (estado.ok) onFechar();
  }, [estado.ok, onFechar]);

  if (!aberto) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-boas-vindas"
        className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-lg"
      >
        <h2 id="titulo-boas-vindas" className="text-base font-semibold">
          Boas-vindas (instalados)
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Envia WhatsApp para clientes com venda instalada na data informada.
        </p>
        <form action={acao} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="slug" value={slug} />
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Data de instalação</span>
            <Input type="date" name="data" required />
          </label>
          {estado.erro ? (
            <p role="alert" className="text-sm text-destructive">
              {estado.erro}
            </p>
          ) : null}
          {estado.ok ? (
            <p role="status" className="text-sm text-muted-foreground">
              {estado.detalhe}
            </p>
          ) : null}
          <div className="mt-2 flex justify-end gap-2">
            <Button type="button" variante="contorno" onClick={onFechar}>
              Fechar
            </Button>
            <Button type="submit" disabled={pendente}>
              {pendente ? "Enviando…" : "Enviar"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
