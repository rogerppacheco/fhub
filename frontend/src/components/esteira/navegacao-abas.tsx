"use client";

import Link from "next/link";

import { ABAS_ESTEIRA, type AbaEsteira } from "@/lib/esteira-modelos";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  aba: AbaEsteira;
  contagens?: { todos: number; pendentes: number; agendados: number };
};

export function NavegacaoAbasEsteira({ slug, aba, contagens }: Props) {
  return (
    <nav
      aria-label="Seções da esteira"
      className="flex gap-1 overflow-x-auto border-b border-border pb-px"
    >
      {ABAS_ESTEIRA.map(({ valor, rotulo, titulo }) => {
        const ativa = valor === aba;
        const href =
          valor === "todos" ? `/t/${slug}/esteira` : `/t/${slug}/esteira?aba=${valor}`;
        const qtd =
          valor === "todos"
            ? contagens?.todos
            : valor === "pendentes"
              ? contagens?.pendentes
              : valor === "agendados"
                ? contagens?.agendados
                : undefined;
        return (
          <Link
            key={valor}
            href={href}
            title={titulo}
            aria-current={ativa ? "page" : undefined}
            className={cn(
              "shrink-0 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
              ativa
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {rotulo}
            {typeof qtd === "number" ? ` (${qtd})` : ""}
          </Link>
        );
      })}
    </nav>
  );
}
