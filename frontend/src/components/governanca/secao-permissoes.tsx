"use client";

import { useMemo, useState } from "react";

import { Input } from "@/components/ui/input";
import { semAcentos } from "@/lib/cadastros-modelos";

type Permissao = { id: number; name: string; codename: string };

type Props = { permissoes: Permissao[] };

export function SecaoPermissoesSistema({ permissoes }: Props) {
  const [filtro, setFiltro] = useState("");
  const termo = semAcentos(filtro.trim());
  const visiveis = useMemo(
    () =>
      permissoes.filter(
        (p) => !termo || semAcentos(`${p.name} ${p.codename}`).includes(termo),
      ),
    [permissoes, termo],
  );

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Todas as Permissões</h2>
      <p className="text-sm text-muted-foreground">Lista somente leitura das permissões do sistema.</p>
      <Input
        type="search"
        value={filtro}
        onChange={(e) => setFiltro(e.target.value)}
        placeholder="Filtrar por nome ou código"
        className="h-10 max-w-md"
      />
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              <th className="px-4 py-2 font-medium">Nome</th>
              <th className="px-4 py-2 font-medium">Código</th>
            </tr>
          </thead>
          <tbody>
            {visiveis.map((p) => (
              <tr key={p.id} className="border-b border-border last:border-0">
                <td className="px-4 py-2">{p.name}</td>
                <td className="px-4 py-2 font-mono text-xs text-muted-foreground">{p.codename}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {visiveis.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhuma permissão.</p>
        ) : null}
      </div>
    </div>
  );
}
