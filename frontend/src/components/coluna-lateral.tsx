"use client";

import type { ReactNode } from "react";

import { useSidebar } from "@/components/sidebar-contexto";
import { cn } from "@/lib/utils";

/** Coluna da sidebar: largura e overflow reagem ao estado colapsado. */
export function ColunaLateral({ children }: { children: ReactNode }) {
  const sidebar = useSidebar();
  const colapsada = Boolean(sidebar?.colapsada);

  return (
    <aside
      className={cn(
        "sticky top-[var(--topbar-height)] hidden h-[calc(100dvh-var(--topbar-height))] shrink-0 flex-col border-r border-border bg-card lg:flex",
        colapsada
          ? "w-[var(--sidebar-width-collapsed)] overflow-visible px-1.5 py-2"
          : "w-[var(--sidebar-width)] overflow-hidden px-2 py-2",
      )}
    >
      {children}
    </aside>
  );
}
