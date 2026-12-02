"use client";

import Link from "next/link";

import { ABAS_FUNIL, type AbaFunil } from "@/lib/funil-modelos";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  aba: AbaFunil;
  contagens?: Partial<Record<AbaFunil, number>>;
};

export function NavegacaoAbasFunil({ slug, aba, contagens }: Props) {
  return (
    <nav
      aria-label="Seções do funil"
      className="flex gap-1 overflow-x-auto border-b border-border pb-px"
    >
      {ABAS_FUNIL.map(({ valor, rotulo }) => {
        const ativa = valor === aba;
        const href =
          valor === "interesse" ? `/t/${slug}/funil` : `/t/${slug}/funil?aba=${valor}`;
        const qtd = contagens?.[valor];
        return (
          <Link
            key={valor}
            href={href}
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
