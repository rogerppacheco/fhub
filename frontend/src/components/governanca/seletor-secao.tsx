"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

import { CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { cn } from "@/lib/utils";

type Item = { valor: string; rotulo: string };
type Grupo = { grupo: string; itens: readonly Item[] };

/**
 * Navegação horizontal compacta de Configurações (substitui a sub-sidebar fixa de 220 px):
 * exibe abas diretas do grupo ativo + seletor compacto com todos os grupos/seções.
 */
export function SeletorSecaoGovernanca({
  slug,
  secao,
  secoes,
}: {
  slug: string;
  secao: string;
  secoes: readonly Grupo[];
}) {
  const router = useRouter();
  const grupoAtual = secoes.find((g) => g.itens.some((i) => i.valor === secao)) ?? secoes[0];

  return (
    <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
      <nav
        aria-label="Seções do grupo atual"
        className="hidden min-w-0 flex-1 items-center gap-1 overflow-x-auto md:flex"
      >
        {grupoAtual.itens.map((item) => {
          const ativa = item.valor === secao;
          return (
            <Link
              key={item.valor}
              href={`/t/${slug}/governanca?secao=${item.valor}`}
              aria-current={ativa ? "page" : undefined}
              className={cn(
                CLASSE_ABA_OPERACAO,
                ativa
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {item.rotulo}
            </Link>
          );
        })}
      </nav>

      <select
        aria-label="Seção de configurações"
        value={secao}
        onChange={(evento) => {
          router.push(`/t/${slug}/governanca?secao=${evento.target.value}`);
        }}
        className="h-control-compact w-full shrink-0 rounded-md border border-input bg-card px-2.5 text-xs font-medium text-foreground outline-none focus-visible:border-ring focus-visible:ring-[2px] focus-visible:ring-ring/25 md:w-56"
      >
        {secoes.map((grupo) => (
          <optgroup key={grupo.grupo} label={grupo.grupo}>
            {grupo.itens.map((item) => (
              <option key={item.valor} value={item.valor}>
                {grupo.grupo} · {item.rotulo}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
