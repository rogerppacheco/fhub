"use client";

import Link from "next/link";

import { CLASSE_ABA_OPERACAO } from "@/components/ui/barra-filtros";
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
      className="flex shrink-0 gap-1 overflow-x-auto border-b border-border"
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
              CLASSE_ABA_OPERACAO,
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
