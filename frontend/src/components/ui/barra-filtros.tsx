"use client";

import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { cn } from "@/lib/utils";

export { CASCA_OPERACAO, CLASSE_ABA_OPERACAO };

export function BarraFiltros({
  ativos,
  children,
}: {
  ativos: number;
  children: ReactNode;
}) {
  const [aberto, setAberto] = useState(true);

  return (
    <div className="shrink-0 rounded-lg border border-border bg-card">
      <button
        type="button"
        className="flex h-control-compact w-full items-center gap-2 px-3 text-sm font-medium"
        aria-expanded={aberto}
        onClick={() => setAberto((v) => !v)}
      >
        <SlidersHorizontal className="size-3.5 text-muted-foreground" aria-hidden="true" />
        Filtros
        {!aberto && ativos > 0 ? (
          <Badge tom="marca">
            {ativos} {ativos === 1 ? "ativo" : "ativos"}
          </Badge>
        ) : null}
        <ChevronDown
          className={cn(
            "ml-auto size-4 text-muted-foreground transition-transform",
            aberto && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>
      {aberto ? <div className="border-t border-border px-3 py-2">{children}</div> : null}
    </div>
  );
}
