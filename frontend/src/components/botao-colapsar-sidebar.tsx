"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";

import { useSidebar } from "@/components/sidebar-contexto";

/** Alterna a sidebar entre expandida e só ícones (desktop). */
export function BotaoColapsarSidebar() {
  const sidebar = useSidebar();
  if (!sidebar) return null;

  const { colapsada, alternar } = sidebar;

  return (
    <button
      type="button"
      onClick={alternar}
      aria-pressed={colapsada}
      aria-label={colapsada ? "Expandir menu lateral" : "Recolher menu lateral"}
      title={colapsada ? "Expandir menu" : "Recolher menu"}
      className="hidden size-8 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40 lg:inline-flex"
    >
      {colapsada ? (
        <PanelLeftOpen className="size-4" aria-hidden="true" />
      ) : (
        <PanelLeftClose className="size-4" aria-hidden="true" />
      )}
    </button>
  );
}
