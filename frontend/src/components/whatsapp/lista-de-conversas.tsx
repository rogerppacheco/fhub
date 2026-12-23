"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  titulo?: string;
  itens: ConversaResumo[];
  fila: FilaInbox;
  filas?: ContagemFilas;
  buscaInicial?: string;
  telefoneAtivo?: string;
  pagina?: number;
  tamanhoPagina?: number;
  temProxima?: boolean;
};

export function ListaDeConversas({
  slug,
  titulo,
  itens,
  fila,
  filas,
  buscaInicial = "",
  telefoneAtivo,
  pagina = 1,
  tamanhoPagina = 25,
  temProxima = false,
}: Props) {
  const router = useRouter();
  const [busca, setBusca] = useState(buscaInicial);
  const [pendente, iniciar] = useTransition();

  function montarQuery(proximaFila: FilaInbox, q: string, proximaPagina: number) {
    const params = new URLSearchParams();
    if (proximaFila !== "todas") params.set("fila", proximaFila);
    if (q.trim()) params.set("q", q.trim());
    if (proximaPagina > 1) params.set("page", String(proximaPagina));
    return params.toString();
  }

  function irPara(proximaFila: FilaInbox, q = busca, proximaPagina = 1) {
    const query = montarQuery(proximaFila, q, proximaPagina);
    const base = telefoneAtivo
      ? `/t/${slug}/whatsapp/${telefoneNaUrl(telefoneAtivo)}`
      : `/t/${slug}/whatsapp`;
    iniciar(() => {
      router.push(`${base}${query ? `?${query}` : ""}`);
    });
  }

  const mostrarPaginacao = pagina > 1 || temProxima;
  const inicio = itens.length > 0 ? (pagina - 1) * tamanhoPagina + 1 : 0;
  const fim = inicio > 0 ? inicio + itens.length - 1 : 0;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-2">
      {/* Header + filtros compactos em 1 faixa */}
      <div
        className={cn(
          "flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-2",
          !titulo && "flex-col items-stretch gap-1.5 pb-2",
        )}
      >
        <div className="flex flex-wrap items-center gap-2">
          {titulo ? (
            <h1 className="text-lg font-semibold tracking-tight">{titulo}</h1>
          ) : null}
          <nav aria-label="Filas de atendimento" className="flex flex-wrap items-center gap-0.5">
            {FILAS_INBOX.map(({ valor, rotulo }) => {
              const ativa = fila === valor;
              const contagem = filas?.[valor];
              return (
                <button
                  key={valor}
                  type="button"
                  disabled={pendente}
                  onClick={() => irPara(valor, busca, 1)}
                  className={cn(
                    "inline-flex h-control-compact items-center border-b-2 px-2 text-xs font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
                    ativa
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {rotulo}
                  {typeof contagem === "number" ? (
                    <span className="ml-1 tabular-nums opacity-70">{contagem}</span>
                  ) : null}
                </button>
              );
            })}
          </nav>
        </div>

        <form
          className={cn(
            "flex items-center gap-1.5",
            titulo ? "w-full sm:w-auto sm:min-w-[230px]" : "w-full",
          )}
          onSubmit={(evento) => {
            evento.preventDefault();
            irPara(fila, busca, 1);
          }}
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder="Buscar nome ou telefone..."
              aria-label="Buscar conversa"
              className="h-control-compact pl-8 text-xs"
            />
          </div>
          {titulo ? (
            <Button type="submit" variante="contorno" tamanho="pequeno" disabled={pendente}>
              Filtrar
            </Button>
          ) : null}
        </form>
      </div>

      {itens.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {buscaInicial.trim()
            ? `Nenhuma conversa encontrada para “${buscaInicial.trim()}”.`
            : "Nenhuma conversa nesta fila."}
        </div>
      ) : (
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto">
          {itens.map((conversa) => {
            const ativa =
              telefoneAtivo !== undefined &&
              conversa.telefone.replace(/\D/g, "") === telefoneAtivo.replace(/\D/g, "");
            const nome = conversa.cliente?.trim() || conversa.telefone_exibicao;
            const query = montarQuery(fila, buscaInicial, pagina);
            return (
              <li key={conversa.id || conversa.telefone}>
                <Link
                  href={`/t/${slug}/whatsapp/${telefoneNaUrl(conversa.telefone)}${query ? `?${query}` : ""}`}
                  className={cn(
                    "flex flex-col gap-1 rounded-lg border px-3 py-2 outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
                    ativa
                      ? "border-primary/40 bg-accent/60"
                      : "border-border bg-card hover:bg-muted/60",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="truncate text-sm font-medium">{nome}</span>
                    <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">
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

      {mostrarPaginacao ? (
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            {inicio > 0 ? `Exibindo ${inicio}–${fim}` : "Página " + pagina}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variante="contorno"
              tamanho="pequeno"
              disabled={pendente || pagina <= 1}
              onClick={() => irPara(fila, buscaInicial, pagina - 1)}
            >
              <ChevronLeft className="size-3.5" />
              Anterior
            </Button>
            <Button
              type="button"
              variante="contorno"
              tamanho="pequeno"
              disabled={pendente || !temProxima}
              onClick={() => irPara(fila, buscaInicial, pagina + 1)}
            >
              Próxima
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
