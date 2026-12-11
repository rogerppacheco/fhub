"use client";

import { useMemo, useState } from "react";

import {
  AreaTabela,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { BarraFiltros } from "@/components/ui/barra-filtros";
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
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">Todas as Permissões</h2>
      <p className="text-sm text-muted-foreground">Lista somente leitura das permissões do sistema.</p>
      <BarraFiltros ativos={filtro.trim() ? 1 : 0}>
        <Input
          type="search"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          placeholder="Filtrar por nome ou código"
          className="h-control-compact max-w-md"
        />
      </BarraFiltros>
      <AreaTabela className="max-h-[32rem] flex-none">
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
