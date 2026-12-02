"use client";

import Link from "next/link";

import { ABAS_COMISSAO, type AbaComissao } from "@/lib/comissao-modelos";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  aba: AbaComissao;
  mes: number;
  ano: number;
};

export function NavegacaoAbasComissao({ slug, aba, mes, ano }: Props) {
  return (
    <nav
      aria-label="Seções de comissão"
      className="flex gap-1 overflow-x-auto border-b border-border pb-px"
    >
      {ABAS_COMISSAO.map(({ valor, rotulo }) => {
        const ativa = valor === aba;
        const params = new URLSearchParams({ mes: String(mes), ano: String(ano) });
        if (valor !== "folha") params.set("aba", valor);
        const href = `/t/${slug}/comissao?${params}`;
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
          </Link>
        );
      })}
    </nav>
  );
}
