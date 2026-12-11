"use client";

import Link from "next/link";

import { ABAS_AUDITORIA, type AbaAuditoria } from "@/lib/auditoria-modelos";
import { cn } from "@/lib/utils";

type Props = { slug: string; aba: AbaAuditoria };

export function NavegacaoAbasAuditoria({ slug, aba }: Props) {
  return (
    <nav
      aria-label="Seções da auditoria"
      className="flex shrink-0 gap-1 overflow-x-auto border-b border-border"
    >
      {ABAS_AUDITORIA.map(({ valor, rotulo }) => {
        const ativa = valor === aba;
        const href =
          valor === "lista"
            ? `/t/${slug}/auditoria`
            : `/t/${slug}/auditoria?aba=${valor}`;
        return (
          <Link
            key={valor}
            href={href}
            aria-current={ativa ? "page" : undefined}
            className={cn(
              "inline-flex h-control-compact shrink-0 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors",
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
