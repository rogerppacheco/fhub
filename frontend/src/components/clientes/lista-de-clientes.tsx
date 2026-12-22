"use client";

import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  AreaTabela,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Cliente } from "@/lib/clientes-modelos";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  itens: Cliente[];
  total: number;
  pagina: number;
  tamanhoPagina: number;
  temAnterior: boolean;
  temProxima: boolean;
  buscaAtual?: string;
};

export function ListaDeClientes({
  slug,
  itens,
  total,
  pagina,
  tamanhoPagina,
  temAnterior,
  temProxima,
  buscaAtual = "",
}: Props) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [buscaLocal, setBuscaLocal] = useState(buscaAtual);
  const [prevBuscaAtual, setPrevBuscaAtual] = useState(buscaAtual);

  if (buscaAtual !== prevBuscaAtual) {
    setPrevBuscaAtual(buscaAtual);
    setBuscaLocal(buscaAtual);
  }

  function navegar(opts: { page?: number; search?: string }) {
    const params = new URLSearchParams();
    const proxBusca = opts.search !== undefined ? opts.search : buscaAtual;
    const proxPagina = opts.page !== undefined ? opts.page : pagina;
    if (proxBusca.trim()) params.set("search", proxBusca.trim());
    if (proxPagina > 1) params.set("page", String(proxPagina));
    if (tamanhoPagina !== 50) params.set("page_size", String(tamanhoPagina));
    const q = params.toString();
    startTransition(() => {
      router.push(`/t/${slug}/clientes${q ? `?${q}` : ""}`);
    });
  }

  function enviarBusca(e: React.FormEvent) {
    e.preventDefault();
    navegar({ search: buscaLocal, page: 1 });
  }

  const inicio = total === 0 ? 0 : (pagina - 1) * tamanhoPagina + 1;
  const fim = total === 0 ? 0 : Math.min(total, inicio + itens.length - 1);
  const totalPaginas = Math.max(1, Math.ceil(total / tamanhoPagina));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <BarraFiltros ativos={buscaAtual ? 1 : 0}>
        <form onSubmit={enviarBusca} className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="text"
              value={buscaLocal}
              onChange={(evento) => setBuscaLocal(evento.target.value)}
              placeholder="Buscar por nome ou CPF/CNPJ…"
              aria-label="Buscar cliente"
              className="h-control-compact pr-8 pl-9"
            />
            {buscaLocal ? (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={() => {
                  setBuscaLocal("");
                  if (buscaAtual) navegar({ search: "", page: 1 });
                }}
                className="absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          <Button type="submit" tamanho="pequeno" disabled={pendente}>
            {pendente ? "Buscando…" : "Buscar"}
          </Button>
          {buscaAtual ? (
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              disabled={pendente}
              onClick={() => {
                setBuscaLocal("");
                navegar({ search: "", page: 1 });
              }}
            >
              Limpar
            </Button>
          ) : null}
        </form>
      </BarraFiltros>

      {itens.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
          <p className="mx-auto max-w-md text-sm leading-6 text-muted-foreground">
            {buscaAtual
              ? `Nenhum cliente encontrado para “${buscaAtual}”.`
              : "Nenhum cliente nesta empresa ainda. Novos clientes entram ao registrar uma venda."}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop (>= md): Tabela fixa com 4 colunas bem distribuídas (zero scroll horizontal em 1366px+) */}
          <AreaTabela className="hidden md:block">
            <TabelaOperacional className="min-w-0 table-fixed">
              <CabecalhoTabela>
                <tr>
                  <Th className="w-[38%]">Cliente</Th>
                  <Th className="w-[20%] whitespace-nowrap">CPF/CNPJ</Th>
                  <Th className="w-[30%]">Contato</Th>
                  <Th className="w-[12%] text-right">Vendas</Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {itens.map((cliente) => (
                  <LinhaTabela
                    key={cliente.id}
                    className={cn("transition-colors hover:bg-muted/60", pendente && "opacity-70")}
                  >
                    <Td>
                      <Link
                        href={`/t/${slug}/clientes/${cliente.id}`}
                        title={cliente.nome_razao_social}
                        className="block truncate font-medium text-foreground outline-none hover:text-primary hover:underline focus-visible:rounded-sm focus-visible:ring-[3px] focus-visible:ring-ring/40"
                      >
                        {cliente.nome_razao_social}
                      </Link>
                    </Td>
                    <Td className="truncate font-mono text-xs whitespace-nowrap tabular-nums">
                      {cliente.cpf_cnpj}
                    </Td>
                    <Td className="truncate text-muted-foreground" title={cliente.telefone1 || cliente.email || undefined}>
                      {cliente.telefone1 || cliente.email || "—"}
                    </Td>
                    <Td className="text-right font-medium tabular-nums">
                      {cliente.vendas_count ?? "—"}
                    </Td>
                  </LinhaTabela>
                ))}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>

          {/* Mobile (< md): Cards compactos sem overflow horizontal */}
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
            {itens.map((cliente) => (
              <article
                key={cliente.id}
                className={cn(
                  "flex flex-col gap-1.5 rounded-xl border border-border bg-card p-3",
                  pendente && "opacity-70",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/t/${slug}/clientes/${cliente.id}`}
                    className="min-w-0 flex-1 truncate text-sm font-semibold text-foreground hover:text-primary hover:underline"
                  >
                    {cliente.nome_razao_social}
                  </Link>
                  <span className="shrink-0 rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-foreground tabular-nums">
                    {cliente.vendas_count ?? 0} venda(s)
                  </span>
                </div>
                <p className="font-mono text-xs text-muted-foreground tabular-nums">
                  {cliente.cpf_cnpj}
                </p>
                {cliente.telefone1 || cliente.email ? (
                  <p className="truncate text-xs text-muted-foreground">
                    {cliente.telefone1 || cliente.email}
                  </p>
                ) : null}
              </article>
            ))}
          </div>

          {/* Rodapé de paginação */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
            <span className="tabular-nums">
              Mostrando <strong className="text-foreground">{inicio.toLocaleString("pt-BR")}</strong>–
              <strong className="text-foreground">{fim.toLocaleString("pt-BR")}</strong> de{" "}
              <strong className="text-foreground">{total.toLocaleString("pt-BR")}</strong>{" "}
              {total === 1 ? "cliente" : "clientes"}
              <span className="hidden sm:inline">
                {" "}
                · Página {pagina} de {totalPaginas}
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                disabled={pendente || !temAnterior || pagina <= 1}
                onClick={() => navegar({ page: Math.max(1, pagina - 1) })}
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Anterior
              </Button>
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                disabled={pendente || !temProxima}
                onClick={() => navegar({ page: pagina + 1 })}
              >
                Próxima
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
