"use client";

import Link from "next/link";

import { CLASSE_ABA_OPERACAO } from "@/components/ui/barra-filtros";
import { ABAS_QUALIDADE, type AbaQualidade } from "@/lib/qualidade-modelos";
import { cn } from "@/lib/utils";

export { ABAS_QUALIDADE, abaQualidadeValida, type AbaQualidade } from "@/lib/qualidade-modelos";

type Props = { slug: string; aba: AbaQualidade; mes: string };

export function NavegacaoAbasQualidade({ slug, aba, mes }: Props) {
  return (
    <nav
      aria-label="Seções de qualidade"
      className="flex shrink-0 gap-1 overflow-x-auto border-b border-border"
    >
      {ABAS_QUALIDADE.map(({ valor, rotulo }) => {
        const params = new URLSearchParams({ mes });
        if (valor !== "tratamento") params.set("aba", valor);
        return (
          <Link
            key={valor}
            href={`/t/${slug}/qualidade?${params}`}
            aria-current={aba === valor ? "page" : undefined}
            className={cn(
              CLASSE_ABA_OPERACAO,
              aba === valor
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {rotulo}
          </Link>
        );
      })}
    </nav>
  );
}
