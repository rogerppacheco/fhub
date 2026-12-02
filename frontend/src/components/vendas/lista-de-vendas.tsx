"use client";

import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { semAcentos } from "@/lib/cadastros-modelos";
import {
  formatarDataHora,
  nomeDoPlano,
  nomeDoStatusTratamento,
  type VendaResumo,
} from "@/lib/vendas-modelos";

type Props = { slug: string; itens: VendaResumo[]; podeCriar: boolean };

export function ListaDeVendas({ slug, itens, podeCriar }: Props) {
  const [busca, setBusca] = useState("");
  const termo = semAcentos(busca.trim());
  const visiveis = itens.filter(
    (item) =>
      termo === "" ||
      semAcentos(
        `${item.id} ${item.cliente_nome_razao_social} ${item.cliente_cpf_cnpj} ${item.telefone1 ?? ""} ${nomeDoPlano(item)} ${item.vendedor_nome ?? ""}`,
      ).includes(termo),
  );

  const botaoNovo = podeCriar ? (
    <Button asChild>
      <Link href={`/t/${slug}/vendas/nova`}>
        <Plus aria-hidden="true" />
        Nova venda
      </Link>
    </Button>
  ) : null;

  return (
    <div className="flex flex-col gap-5">
      {itens.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder="Buscar venda"
              aria-label="Buscar venda"
              className="h-10 pl-10"
            />
          </div>
          <div className="sm:ml-auto">{botaoNovo}</div>
        </div>
      ) : null}

      {itens.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border px-6 py-12 text-center">
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            Nenhuma venda registrada nesta empresa. Comece cadastrando a primeira.
          </p>
          {botaoNovo}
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
                    #
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Cliente
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Plano
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Status
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Criada em
                  </th>
                </tr>
              </thead>
              <tbody>
                {visiveis.map((venda) => (
                  <tr key={venda.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-3.5 tabular-nums">
                      <Link
                        href={`/t/${slug}/vendas/${venda.id}`}
                        className="font-medium hover:underline"
                      >
                        {venda.id}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/t/${slug}/vendas/${venda.id}`}
                        className="font-medium hover:underline"
                      >
                        {venda.cliente_nome_razao_social}
                      </Link>
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        {venda.cliente_cpf_cnpj}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">{nomeDoPlano(venda)}</td>
                    <td className="px-5 py-3.5">{nomeDoStatusTratamento(venda)}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-muted-foreground">
                      {formatarDataHora(venda.data_criacao)}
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
