"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { semAcentos } from "@/lib/cadastros-modelos";
import {
  formatarData,
  nomeMotivoPendencia,
  nomeStatusEsteira,
  type StatusEsteiraContagem,
  type VendaFilaEsteira,
} from "@/lib/esteira-modelos";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  aba: string;
  itens: VendaFilaEsteira[];
  statusTodos: StatusEsteiraContagem[];
  statusAtual?: string;
  total: number;
};

export function ListaFilaEsteira({
  slug,
  aba,
  itens,
  statusTodos,
  statusAtual = "",
  total,
}: Props) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [busca, setBusca] = useState("");
  const termo = semAcentos(busca.trim());
  const visiveis = itens.filter(
    (item) =>
      termo === "" ||
      semAcentos(
        `${item.id} ${item.cliente_nome_razao_social ?? ""} ${item.cliente_cpf_cnpj ?? ""} ${item.telefone1 ?? ""} ${item.plano_nome ?? ""} ${item.vendedor_nome ?? ""} ${item.ordem_servico ?? ""}`,
      ).includes(termo),
  );

  function filtrarStatus(id: string) {
    const params = new URLSearchParams();
    if (aba && aba !== "todos") params.set("aba", aba);
    if (id) params.set("status", id);
    const query = params.toString();
    startTransition(() => {
      router.push(`/t/${slug}/esteira${query ? `?${query}` : ""}`);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      {statusTodos.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            tamanho="pequeno"
            variante={!statusAtual ? "primario" : "contorno"}
            disabled={pendente}
            onClick={() => filtrarStatus("")}
          >
            Todos ({total})
          </Button>
          {statusTodos.map((chip) => {
            const id = String(chip.id);
            const ativo = statusAtual === id;
            return (
              <Button
                key={id}
                type="button"
                tamanho="pequeno"
                variante={ativo ? "primario" : "contorno"}
                disabled={pendente}
                onClick={() => filtrarStatus(id)}
              >
                {chip.nome} ({chip.count})
              </Button>
            );
          })}
        </div>
      ) : null}

      {itens.length > 0 ? (
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar na esteira"
            aria-label="Buscar na esteira"
            className="h-10 pl-10"
          />
        </div>
      ) : null}

      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhuma venda aberta na esteira desta empresa.
        </p>
      ) : visiveis.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhum resultado para a busca.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {visiveis.map((item) => (
            <li key={item.id}>
              <Link
                href={`/t/${slug}/esteira/${item.id}`}
                className={cn(
                  "flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-muted/60 sm:flex-row sm:items-center sm:justify-between sm:gap-4",
                )}
              >
                <div className="min-w-0">
                  <p className="truncate font-medium">
                    {item.cliente_nome_razao_social || `Venda #${item.id}`}
                  </p>
                  <p className="mt-0.5 truncate text-sm text-muted-foreground">
                    OS {item.ordem_servico || "—"} · {item.vendedor_nome || "Sem vendedor"} ·{" "}
                    {item.plano_nome || "Sem plano"}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2 text-sm">
                  <span className="rounded-md bg-muted px-2 py-0.5 font-medium">
                    {nomeStatusEsteira(item)}
                  </span>
                  {item.data_agendamento ? (
                    <span className="text-muted-foreground">
                      Ag. {formatarData(item.data_agendamento)}
                      {item.periodo_agendamento ? ` · ${item.periodo_agendamento}` : ""}
                    </span>
                  ) : (
                    <span className="text-muted-foreground">{nomeMotivoPendencia(item)}</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
