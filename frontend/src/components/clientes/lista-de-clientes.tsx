"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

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
    <div className="flex flex-col gap-5">
      {itens.length > 0 ? (
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            placeholder="Buscar cliente"
            aria-label="Buscar cliente"
            className="h-10 pl-10"
          />
        </div>
      ) : null}

      {itens.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border px-6 py-12 text-center">
          <p className="mx-auto max-w-md text-sm leading-6 text-muted-foreground">
            Nenhum cliente nesta empresa ainda. Novos clientes entram ao registrar uma venda.
          </p>
        </div>
      ) : visiveis.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          Nenhum resultado para “{busca.trim()}”.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Cliente
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium whitespace-nowrap">
                    CPF/CNPJ
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Contato
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium text-right">
                    Vendas
                  </th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((cliente) => (
                  <tr key={cliente.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/t/${slug}/clientes/${cliente.id}`}
                        className="font-medium text-foreground outline-none hover:underline focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/40"
                      >
                        {cliente.nome_razao_social}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap tabular-nums">
                      {cliente.cpf_cnpj}
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      {cliente.telefone1 || cliente.email || "—"}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums">
                      {cliente.vendas_count ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
