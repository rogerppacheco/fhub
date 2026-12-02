"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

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
    <nav aria-label="Cadastros" className="overflow-x-auto">
      {/* A linha fica neste bloco interno: a aba ativa desce 1px sobre ela sem
          transbordar a área de rolagem. */}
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
                "-mb-px rounded-t-lg border-b-2 px-3.5 py-2.5 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:bg-muted",
                ativa
                  ? "border-primary text-foreground"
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
