"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CLASSE_ABA_OPERACAO } from "@/components/ui/barra-filtros";
import { cn } from "@/lib/utils";

const ABAS = [
  { aba: "operadoras", rotulo: "Operadoras" },
  { aba: "planos", rotulo: "Planos" },
  { aba: "formas-pagamento", rotulo: "Formas de pagamento" },
  { aba: "status", rotulo: "Status" },
];

export function AbasDeCadastros({ slug, ativa }: { slug: string; ativa?: string }) {
  const atual = usePathname();
  const base = `/t/${slug}/governanca?secao=cadastros_gerais&aba=`;

  return (
    <nav aria-label="Cadastros" className="shrink-0 overflow-x-auto">
      <div className="flex min-w-max gap-1 border-b border-border">
        {ABAS.map(({ aba, rotulo }) => {
          const href = `${base}${aba}`;
          const selecionada = ativa ? ativa === aba : atual.endsWith(aba);
          return (
            <Link
              key={href}
              href={href}
              aria-current={selecionada ? "page" : undefined}
              className={cn(
                CLASSE_ABA_OPERACAO,
                "outline-none focus-visible:bg-muted",
                selecionada
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {rotulo}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
