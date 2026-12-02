"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  buscarAntecipar,
  solicitarAntecipar,
  type EstadoAntecipar,
} from "@/lib/acoes-antecipar";

const INICIAL: EstadoAntecipar = {};

export function BuscaAntecipar({ slug }: { slug: string }) {
  const [estBusca, acaoBusca, pendBusca] = useActionState(buscarAntecipar, INICIAL);
  const [estSol, acaoSol, pendSol] = useActionState(solicitarAntecipar, INICIAL);

  return (
    <div className="flex flex-col gap-4">
      <form action={acaoBusca} className="flex flex-wrap gap-2">
        <input type="hidden" name="slug" value={slug} />
        <Input name="q" placeholder="OS, CPF ou contrato" className="max-w-sm" />
        <Button type="submit" tamanho="pequeno" disabled={pendBusca}>
          {pendBusca ? "Buscando…" : "Buscar"}
        </Button>
      </form>

      {estBusca.erro || estSol.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {estBusca.erro || estSol.erro}
        </p>
      ) : null}
      {estSol.ok ? (
        <p role="status" className="text-sm text-muted-foreground">
          {estSol.detalhe}
        </p>
      ) : null}

      {(estBusca.resultados || []).length > 0 ? (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {(estBusca.resultados || []).map((item, i) => (
            <li
              key={String(item.id ?? item.venda_id ?? i)}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium">
                  {String(item.cliente_nome || item.os || `Venda #${item.venda_id || item.id}`)}
                </p>
                <p className="text-muted-foreground">
                  {[item.os, item.cpf, item.status_esteira].filter(Boolean).map(String).join(" · ")}
                </p>
              </div>
              <form action={acaoSol} className="flex flex-wrap items-center gap-2">
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="venda_id" value={String(item.venda_id ?? item.id ?? "")} />
                <Input name="observacao" placeholder="Obs." className="w-40" />
                <Button type="submit" tamanho="pequeno" disabled={pendSol}>
                  Solicitar
                </Button>
              </form>
            </li>
          ))}
        </ul>
      ) : estBusca.ok ? (
        <p className="text-sm text-muted-foreground">{estBusca.detalhe || "Sem resultados."}</p>
      ) : null}
    </div>
  );
}
