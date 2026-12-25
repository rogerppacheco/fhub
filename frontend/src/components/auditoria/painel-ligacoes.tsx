"use client";

import { ChevronDown, Search, SlidersHorizontal } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sincronizarLigacoesLote } from "@/lib/acoes-auditoria";
import {
  ACAO_INICIAL,
  formatarDataHora,
  formatarDuracao,
  resolverUrlGravacaoAuditoria,
  type HistoricoLigacoes,
} from "@/lib/auditoria-modelos";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  historico: HistoricoLigacoes;
  buscaInicial?: string;
};

export function PainelLigacoes({ slug, historico, buscaInicial = "" }: Props) {
  const router = useRouter();
  const [pendenteNav, startTransition] = useTransition();
  const [busca, setBusca] = useState(buscaInicial);
  const [filtrosAbertos, setFiltrosAbertos] = useState(true);
  const [estado, acao, pendenteSync] = useActionState(sincronizarLigacoesLote, ACAO_INICIAL);
  const filtrosAtivos = buscaInicial.trim() ? 1 : 0;

  function aplicarBusca(evento: React.FormEvent) {
    evento.preventDefault();
    const params = new URLSearchParams({ aba: "ligacoes" });
    if (busca.trim()) params.set("q", busca.trim());
    startTransition(() => {
      router.push(`/t/${slug}/auditoria?${params}`);
    });
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="shrink-0 rounded-lg border border-border bg-card">
        <button
          type="button"
          className="flex h-control-compact w-full items-center gap-2 px-3 text-sm font-medium"
          aria-expanded={filtrosAbertos}
          onClick={() => setFiltrosAbertos((aberto) => !aberto)}
        >
          <SlidersHorizontal className="size-3.5 text-muted-foreground" aria-hidden="true" />
          Filtros
          {!filtrosAbertos && filtrosAtivos > 0 ? (
            <Badge tom="marca">
              {filtrosAtivos} {filtrosAtivos === 1 ? "ativo" : "ativos"}
            </Badge>
          ) : null}
          <ChevronDown
            className={cn(
              "ml-auto size-4 text-muted-foreground transition-transform",
              filtrosAbertos && "rotate-180",
            )}
            aria-hidden="true"
          />
        </button>
        {filtrosAbertos ? (
          <div className="flex flex-col gap-2 border-t border-border px-3 py-2 sm:flex-row sm:items-center">
            <form onSubmit={aplicarBusca} className="flex w-full gap-1.5 sm:max-w-md">
              <div className="relative min-w-0 flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                  placeholder="Cliente, CPF, telefone ou pedido"
                  aria-label="Buscar ligações"
                  className="h-control-compact pl-8"
                />
              </div>
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendenteNav}>
                Buscar
              </Button>
            </form>
            <form action={acao} className="sm:ml-auto">
              <input type="hidden" name="slug" value={slug} />
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendenteSync}>
                {pendenteSync ? "Sincronizando…" : "Sync lote"}
              </Button>
            </form>
          </div>
        ) : null}
      </div>

      {estado.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {estado.erro}
        </p>
      ) : null}
      {estado.ok ? (
        <p role="status" className="text-sm text-success">
          Sincronização solicitada.
        </p>
      ) : null}

      <p className="shrink-0 text-xs text-muted-foreground">
        {historico.count} ligação(ões)
        {historico.data_inicio && historico.data_fim
          ? ` · ${historico.data_inicio} a ${historico.data_fim}`
          : ""}
        {historico.total_pages > 1
          ? ` · página ${historico.page}/${historico.total_pages}`
          : ""}
      </p>

      {historico.results.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhuma ligação encontrada neste período.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Cliente</Th>
                <Th>Destino</Th>
                <Th>Status</Th>
                <Th>Duração</Th>
                <Th>Auditor</Th>
                <Th>Quando</Th>
                <Th>Gravação</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {historico.results.map((ligacao) => (
                <LinhaTabela key={ligacao.id}>
                  <Td>
                    {ligacao.venda_id ? (
                      <Link
                        href={`/t/${slug}/auditoria/${ligacao.venda_id}`}
                        className="font-medium hover:underline"
                      >
                        {ligacao.cliente_nome || `#${ligacao.venda_id}`}
                      </Link>
                    ) : (
                      <span className="font-medium">{ligacao.cliente_nome || "—"}</span>
                    )}
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {ligacao.cliente_cpf_cnpj || "—"}
                    </p>
                  </Td>
                  <Td className="tabular-nums">{ligacao.numero_destino || "—"}</Td>
                  <Td>
                    <BadgeStatus>{ligacao.status || "—"}</BadgeStatus>
                  </Td>
                  <Td className="tabular-nums">{formatarDuracao(ligacao.duracao_segundos)}</Td>
                  <Td className="text-muted-foreground">{ligacao.auditor || "—"}</Td>
                  <Td className="whitespace-nowrap text-muted-foreground">
                    {formatarDataHora(ligacao.criado_em)}
                  </Td>
                  <Td>
                    {(() => {
                      const url = resolverUrlGravacaoAuditoria(
                        slug,
                        ligacao.id,
                        ligacao.link_gravacao_onedrive,
                        ligacao.link_gravacao_provedor,
                      );
                      return url ? (
                        <a
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-medium hover:underline"
                        >
                          Ouvir
                        </a>
                      ) : (
                        "—"
                      );
                    })()}
                  </Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}
    </div>
  );
}
