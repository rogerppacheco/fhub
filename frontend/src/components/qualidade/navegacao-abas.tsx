"use client";

import Link from "next/link";

import { CLASSE_ABA_OPERACAO } from "@/components/ui/barra-filtros";
import { cn } from "@/lib/utils";

export const ABAS_QUALIDADE = [
  { valor: "tratamento", rotulo: "Tratamento" },
  { valor: "painel", rotulo: "Painel" },
  { valor: "dash_nio", rotulo: "Dashboard FPD" },
  { valor: "faltam", rotulo: "Faltam no CRM" },
  { valor: "envios", rotulo: "Envios" },
] as const;

export type AbaQualidade = (typeof ABAS_QUALIDADE)[number]["valor"];

export function abaQualidadeValida(v: unknown): AbaQualidade {
  const s = Array.isArray(v) ? v[0] : v;
  if (ABAS_QUALIDADE.some((a) => a.valor === s)) return s as AbaQualidade;
  return "tratamento";
}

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
