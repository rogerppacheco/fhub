"use client";

import { Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  FILAS_INBOX,
  formatarQuando,
  rotuloDoStatus,
  telefoneNaUrl,
  type ContagemFilas,
  type ConversaResumo,
  type FilaInbox,
} from "@/lib/whatsapp-modelos";

type Props = {
  slug: string;
  itens: ConversaResumo[];
  fila: FilaInbox;
  filas?: ContagemFilas;
  buscaInicial?: string;
  telefoneAtivo?: string;
};

export function ListaDeConversas({
  slug,
  itens,
  fila,
  filas,
  buscaInicial = "",
  telefoneAtivo,
}: Props) {
  const router = useRouter();
  const [busca, setBusca] = useState(buscaInicial);
  const [, iniciar] = useTransition();

  function irPara(proximaFila: FilaInbox, q = busca) {
    const params = new URLSearchParams();
    if (proximaFila !== "todas") params.set("fila", proximaFila);
    if (q.trim()) params.set("q", q.trim());
    const query = params.toString();
    iniciar(() => {
      router.push(`/t/${slug}/whatsapp${query ? `?${query}` : ""}`);
    });
  }

  const ativos = (fila !== "todas" ? 1 : 0) + (buscaInicial.trim() || busca.trim() ? 1 : 0);

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <BarraFiltros ativos={ativos}>
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-1">
            {FILAS_INBOX.map(({ valor, rotulo }) => {
              const ativa = fila === valor;
              const contagem = filas?.[valor];
              return (
                <button
                  key={valor}
                  type="button"
                  onClick={() => irPara(valor)}
                  className={cn(
                    "inline-flex h-control-compact items-center rounded-md px-2.5 text-xs font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
                    ativa
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {rotulo}
                  {typeof contagem === "number" ? (
                    <span className="ml-1 tabular-nums opacity-70">{contagem}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
          <form
            className="relative"
            onSubmit={(evento) => {
              evento.preventDefault();
              irPara(fila, busca);
            }}
          >
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder="Buscar por nome ou telefone"
              aria-label="Buscar conversa"
              className="h-control-compact pl-9"
            />
          </form>
        </div>
      </BarraFiltros>

      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhuma conversa nesta fila.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto">
          {itens.map((conversa) => {
            const ativa =
              telefoneAtivo !== undefined &&
              conversa.telefone.replace(/\D/g, "") === telefoneAtivo.replace(/\D/g, "");
            const nome = conversa.cliente?.trim() || conversa.telefone_exibicao;
            const hrefParams = new URLSearchParams();
            if (fila !== "todas") hrefParams.set("fila", fila);
            if (buscaInicial.trim()) hrefParams.set("q", buscaInicial.trim());
            const query = hrefParams.toString();
            return (
              <li key={conversa.id || conversa.telefone}>
                <Link
                  href={`/t/${slug}/whatsapp/${telefoneNaUrl(conversa.telefone)}${query ? `?${query}` : ""}`}
                  className={cn(
                    "flex flex-col gap-1 rounded-lg border px-3 py-2 outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
                    ativa
                      ? "border-border bg-accent/60"
                      : "border-border bg-card hover:bg-muted/60",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="truncate text-sm font-medium">{nome}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {formatarQuando(conversa.ultima_em)}
                    </span>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {conversa.ultima_mensagem || "Sem mensagens"}
                  </p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <Badge tom={conversa.janela_aberta ? "positivo" : "neutro"}>
                      {conversa.janela_aberta ? "Janela aberta" : "Janela fechada"}
                    </Badge>
                    <Badge>{rotuloDoStatus(conversa.status)}</Badge>
                    {conversa.unread_count > 0 ? (
                      <Badge tom="marca">{conversa.unread_count} nova(s)</Badge>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
