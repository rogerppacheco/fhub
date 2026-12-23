"use client";

import { Search } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";

import {
  AreaTabela,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { Input } from "@/components/ui/input";
import { semAcentos } from "@/lib/cadastros-modelos";

type Permissao = { id: number; name: string; codename: string };

type Props = { permissoes: Permissao[] };

export function SecaoPermissoesSistema({ permissoes }: Props) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [filtro, setFiltro] = useState(() => searchParams.get("q") ?? "");

  const atualizarFiltro = useCallback(
    (valor: string) => {
      setFiltro(valor);
      if (typeof window === "undefined") return;
      const sp = new URLSearchParams(window.location.search);
      if (valor.trim()) sp.set("q", valor.trim());
      else sp.delete("q");
      const qs = sp.toString();
      window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname],
  );

  const termo = semAcentos(filtro.trim());
  const visiveis = useMemo(
    () =>
      permissoes.filter(
        (p) => !termo || semAcentos(`${p.name} ${p.codename}`).includes(termo),
      ),
    [permissoes, termo],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative min-w-52 flex-1 sm:max-w-md">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={filtro}
            onChange={(e) => atualizarFiltro(e.target.value)}
            placeholder="Filtrar por nome ou código…"
            aria-label="Filtrar permissões"
            className="h-control-compact pl-8"
          />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {visiveis.length} de {permissoes.length} permissões (somente leitura)
        </span>
      </div>
      <AreaTabela>
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Nome</Th>
              <Th>Código</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {visiveis.map((p) => (
              <LinhaTabela key={p.id}>
                <Td>{p.name}</Td>
                <Td className="font-mono text-xs text-muted-foreground">{p.codename}</Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>
      {visiveis.length === 0 ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhuma permissão.</p>
      ) : null}
    </div>
  );
}
