"use client";

import Link from "next/link";

import { CLASSE_ABA_OPERACAO } from "@/components/ui/barra-filtros";
import { cn } from "@/lib/utils";

export type AbaGovernanca = { valor: string; rotulo: string };

type Props = {
  slug: string;
  secao: string;
  abas: AbaGovernanca[];
  aba: string;
  param?: string;
};

/** Abas internas de uma seção (`?secao=…&aba=…`). */
export function SubtabsGovernanca({ slug, secao, abas, aba, param = "aba" }: Props) {
  return (
    <nav aria-label="Subseções" className="overflow-x-auto">
      <div className="flex min-w-max gap-1 border-b border-border">
        {abas.map((item) => {
          const ativa = aba === item.valor;
          return (
            <Link
              key={item.valor}
              href={`/t/${slug}/governanca?secao=${secao}&${param}=${item.valor}`}
              aria-current={ativa ? "page" : undefined}
              className={cn(
                CLASSE_ABA_OPERACAO,
                ativa
                  ? "border-primary text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {item.rotulo}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
