"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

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
import type { Cliente } from "@/lib/clientes-modelos";

type Props = { slug: string; itens: Cliente[] };

export function ListaDeClientes({ slug, itens }: Props) {
  const [busca, setBusca] = useState("");
  const termo = semAcentos(busca.trim());
  const visiveis = itens.filter(
    (item) =>
      termo === "" ||
      semAcentos(
        `${item.nome_razao_social} ${item.cpf_cnpj} ${item.email ?? ""} ${item.telefone1 ?? ""}`,
      ).includes(termo),
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {itens.length > 0 ? (
        <BarraFiltros ativos={busca.trim() ? 1 : 0}>
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder="Buscar cliente"
              aria-label="Buscar cliente"
              className="h-control-compact pl-9"
            />
          </div>
        </BarraFiltros>
      ) : null}

      {itens.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
          <p className="mx-auto max-w-md text-sm leading-6 text-muted-foreground">
            Nenhum cliente nesta empresa ainda. Novos clientes entram ao registrar uma venda.
          </p>
        </div>
      ) : visiveis.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum resultado para “{busca.trim()}”.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Cliente</Th>
                <Th className="whitespace-nowrap">CPF/CNPJ</Th>
                <Th>Contato</Th>
                <Th className="text-right">Vendas</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {visiveis.map((cliente) => (
                <LinhaTabela key={cliente.id}>
                  <Td>
                    <Link
                      href={`/t/${slug}/clientes/${cliente.id}`}
                      className="font-medium text-foreground outline-none hover:underline focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/40"
                    >
                      {cliente.nome_razao_social}
                    </Link>
                  </Td>
                  <Td className="whitespace-nowrap tabular-nums">{cliente.cpf_cnpj}</Td>
                  <Td className="text-muted-foreground">
                    {cliente.telefone1 || cliente.email || "—"}
                  </Td>
                  <Td className="text-right tabular-nums">{cliente.vendas_count ?? "—"}</Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}
    </div>
  );
}
