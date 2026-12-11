import type { ComponentProps, ReactNode } from "react";

import { Badge, type TomDoSelo } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

/** Área de rolagem única da grade: a página não ganha um segundo scroll vertical. */
export function AreaTabela({ className, children, ...props }: ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "min-h-0 w-full flex-1 overflow-auto rounded-lg border border-border bg-card",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

export function TabelaOperacional({ className, ...props }: ComponentProps<"table">) {
  return <table className={cn("w-full min-w-max border-collapse text-sm", className)} {...props} />;
}

export function CabecalhoTabela({ className, ...props }: ComponentProps<"thead">) {
  return <thead className={cn("sticky top-0 z-10 bg-card", className)} {...props} />;
}

export function Th({ className, ...props }: ComponentProps<"th">) {
  return (
    <th
      scope="col"
      className={cn(
        "sticky top-0 border-b border-border bg-card px-3 py-2 text-left text-xs font-medium tracking-wide text-muted-foreground uppercase",
        className,
      )}
      {...props}
    />
  );
}

export function Td({ className, ...props }: ComponentProps<"td">) {
  return <td className={cn("px-3 py-2 align-middle", className)} {...props} />;
}

export function LinhaTabela({ className, ...props }: ComponentProps<"tr">) {
  return <tr className={cn("border-b border-border last:border-0", className)} {...props} />;
}

export function tomDoStatus(nome: string): TomDoSelo {
  const n = nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  if (
    n.includes("REPROV") ||
    n.includes("CANCEL") ||
    n.includes("ERRO") ||
    n.includes("FALHA") ||
    n.includes("RECUS")
  ) {
    return "negativo";
  }
  if (n.includes("PEND") || n.includes("AGUARD") || n.includes("RETORN")) return "alerta";
  if (
    n.includes("APROV") ||
    n.includes("CADASTR") ||
    n.includes("AUDIT") ||
    n.includes("CONCLU") ||
    n.includes("FINAL") ||
    n.includes("ATEND")
  ) {
    return "positivo";
  }
  if (n.includes("ANDAMENTO") || n.includes("TRATAT") || n.includes("ALOC")) return "marca";
  return "neutro";
}

export function BadgeStatus({ children, tom }: { children: ReactNode; tom?: TomDoSelo }) {
  const texto = typeof children === "string" ? children : "";
  return <Badge tom={tom ?? (texto ? tomDoStatus(texto) : "neutro")}>{children || "—"}</Badge>;
}

export const CLASSE_SELECT_FORM =
  "h-control-form w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25";
