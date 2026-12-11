"use client";

import { useActionState } from "react";

import { BadgeStatus } from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { fecharPagamentoMes, reabrirPagamentoMes } from "@/lib/acoes-comissao";
import type { EstadoAcaoComissao } from "@/lib/comissao-modelos";

const INICIAL: EstadoAcaoComissao = {};

type Props = {
  slug: string;
  mes: number;
  ano: number;
  status: "Fechado" | "Aberto";
  totalLiquido: number;
};

export function FechamentoMesComissao({ slug, mes, ano, status, totalLiquido }: Props) {
  const [estFechar, acaoFechar, pendFechar] = useActionState(fecharPagamentoMes, INICIAL);
  const [estReabrir, acaoReabrir, pendReabrir] = useActionState(reabrirPagamentoMes, INICIAL);
  const fechado = status === "Fechado";
  const est = fechado ? estReabrir : estFechar;

  return (
    <div className="flex shrink-0 flex-col gap-2 rounded-lg border border-border bg-card px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <BadgeStatus tom={fechado ? "positivo" : "alerta"}>
          {fechado ? "Mês fechado e pago" : "Mês aberto"}
        </BadgeStatus>
        <span className="text-muted-foreground">
          Total líquido equipe:{" "}
          {totalLiquido.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        {fechado ? (
          <form
            action={acaoReabrir}
            onSubmit={(e) => {
              if (!window.confirm("Reabrir mês?")) e.preventDefault();
            }}
          >
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="ano" value={ano} />
            <input type="hidden" name="mes" value={mes} />
            <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendReabrir}>
              {pendReabrir ? "Reabrindo…" : "Reabrir mês"}
            </Button>
          </form>
        ) : (
          <form
            action={acaoFechar}
            onSubmit={(e) => {
              if (!window.confirm("Fechar pagamento do mês?")) e.preventDefault();
            }}
          >
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="ano" value={ano} />
            <input type="hidden" name="mes" value={mes} />
            <input type="hidden" name="total_pago" value={String(totalLiquido)} />
            <Button type="submit" tamanho="pequeno" disabled={pendFechar}>
              {pendFechar ? "Fechando…" : "Fechar pagamento"}
            </Button>
          </form>
        )}
      </div>
      {est.erro ? (
        <p role="alert" className="basis-full text-sm text-destructive">
          {est.erro}
        </p>
      ) : null}
      {est.ok ? (
        <p role="status" className="basis-full text-sm text-muted-foreground">
          {est.detalhe}
        </p>
      ) : null}
    </div>
  );
}
