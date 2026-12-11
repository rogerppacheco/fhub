"use client";

import { useRouter } from "next/navigation";

type Item = { valor: string; rotulo: string };
type Grupo = { grupo: string; itens: readonly Item[] };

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

  return (
    <label className="flex shrink-0 flex-col gap-1 lg:hidden">
      <span className="text-xs font-medium text-muted-foreground">Seção</span>
      <select
        aria-label="Seção de configurações"
        value={secao}
        onChange={(evento) => {
          router.push(`/t/${slug}/governanca?secao=${evento.target.value}`);
        }}
        className="h-control-form w-full rounded-md border border-input bg-card px-3 text-sm"
      >
        {secoes.map((grupo) => (
          <optgroup key={grupo.grupo} label={grupo.grupo}>
            {grupo.itens.map((item) => (
              <option key={item.valor} value={item.valor}>
                {item.rotulo}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}
