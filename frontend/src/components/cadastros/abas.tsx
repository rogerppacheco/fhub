"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { CLASSE_ABA_OPERACAO } from "@/components/ui/barra-filtros";
import { cn } from "@/lib/utils";

const ABAS = [
  { caminho: "", rotulo: "Operadoras" },
  { caminho: "/planos", rotulo: "Planos" },
  { caminho: "/formas-de-pagamento", rotulo: "Formas de pagamento" },
  { caminho: "/status", rotulo: "Status" },
];

export function AbasDeCadastros({ slug }: { slug: string }) {
  const atual = usePathname();
  const base = `/t/${slug}/cadastros`;

  return (
    <nav aria-label="Cadastros" className="shrink-0 overflow-x-auto">
      <div className="flex min-w-max gap-1 border-b border-border">
        {ABAS.map(({ caminho, rotulo }) => {
          const href = `${base}${caminho}`;
          const ativa = atual === href;
          return (
            <Link
              key={href}
              href={href}
              aria-current={ativa ? "page" : undefined}
              className={cn(
                CLASSE_ABA_OPERACAO,
                "outline-none focus-visible:bg-muted",
                ativa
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
