"use client";

import type { ReactNode } from "react";

import { useSidebar } from "@/components/sidebar-contexto";
import { cn } from "@/lib/utils";

/** Coluna da sidebar: largura reage ao estado colapsado. */
export function ColunaLateral({ children }: { children: ReactNode }) {
  const sidebar = useSidebar();
  const colapsada = Boolean(sidebar?.colapsada);

  return (
    <aside
      className={cn(
        "sticky top-[var(--topbar-height)] hidden h-[calc(100dvh-var(--topbar-height))] shrink-0 overflow-y-auto border-r border-border bg-card lg:block",
        colapsada
          ? "w-[var(--sidebar-width-collapsed)] px-1.5 py-2"
          : "w-[var(--sidebar-width)] px-2 py-2",
      )}
    >
      {children}
    </aside>
  );
}
