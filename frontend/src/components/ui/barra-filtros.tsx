"use client";

import { ChevronDown, SlidersHorizontal } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const CASCA_OPERACAO =
  "flex h-[calc(100dvh-var(--topbar-height)-2rem)] min-h-0 flex-col gap-3 overflow-hidden max-lg:h-[calc(100dvh-var(--topbar-height)-5.25rem)]";

export const CLASSE_ABA_OPERACAO =
  "inline-flex h-control-compact shrink-0 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors";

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
