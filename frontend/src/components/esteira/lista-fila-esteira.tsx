"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  enviarPossoAntecipar,
  enviarPossoReagendar,
  nioReagendamentoUnitario,
  type EstadoAcaoEsteira,
} from "@/lib/acoes-esteira";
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
  page?: number;
  pageSize?: number;
  datas?: Record<string, number>;
  dataAtual?: string;
  periodoAtual?: string;
  tipoPendenciaAtual?: string;
  motivosPendentes?: Array<{ id: number; nome: string; tipo_pendencia: string; count: number }>;
  motivoAtual?: string;
};

const INICIAL: EstadoAcaoEsteira = {};

function AcaoLinha({
  slug,
  vendaId,
  rotulo,
  action,
}: {
  slug: string;
  vendaId: number;
  rotulo: string;
  action: (
    estado: EstadoAcaoEsteira,
    form: FormData,
  ) => Promise<EstadoAcaoEsteira>;
}) {
  const [estado, acao, pendente] = useActionState(action, INICIAL);
  return (
    <form action={acao} className="inline">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="venda_id" value={vendaId} />
      <button
        type="submit"
        disabled={pendente}
        className="text-xs text-muted-foreground underline-offset-2 hover:underline disabled:opacity-50"
        title={estado.erro || estado.detalhe || rotulo}
      >
        {pendente ? "…" : rotulo}
      </button>
    </form>
  );
}

export function ListaFilaEsteira({
  slug,
  aba,
  itens,
  statusTodos,
  statusAtual = "",
  total,
  page = 1,
  pageSize = 50,
  datas = {},
  dataAtual = "",
  periodoAtual = "",
  tipoPendenciaAtual = "",
  motivosPendentes = [],
  motivoAtual = "",
}: Props) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function navegar(mutador: (params: URLSearchParams) => void) {
    const params = new URLSearchParams();
    if (aba && aba !== "todos") params.set("aba", aba);
    if (statusAtual) params.set("status", statusAtual);
    if (dataAtual) params.set("data", dataAtual);
    if (periodoAtual) params.set("periodo", periodoAtual);
    if (tipoPendenciaAtual) params.set("tipo_pendencia", tipoPendenciaAtual);
    if (motivoAtual) params.set("motivo", motivoAtual);
    if (page > 1) params.set("page", String(page));
    mutador(params);
    const query = params.toString();
    startTransition(() => {
      router.push(`/t/${slug}/esteira${query ? `?${query}` : ""}`);
    });
  }

  const datasOrdenadas = Object.entries(datas).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="flex flex-col gap-4">
      {statusTodos.length > 0 && (aba === "todos" || !aba) ? (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            tamanho="pequeno"
            variante={!statusAtual ? "primario" : "contorno"}
            disabled={pendente}
            onClick={() =>
              navegar((p) => {
                p.delete("status");
                p.delete("page");
              })
            }
          >
            Todos ({total})
          </Button>
          {statusTodos.map((chip) => {
            const id = String(chip.id);
            return (
              <Button
                key={id}
                type="button"
                tamanho="pequeno"
                variante={statusAtual === id ? "primario" : "contorno"}
                disabled={pendente}
                onClick={() =>
                  navegar((p) => {
                    p.set("status", id);
                    p.delete("page");
                  })
                }
              >
                {chip.nome} ({chip.count})
              </Button>
            );
          })}
        </div>
      ) : null}

      {aba === "agendados" && datasOrdenadas.length > 0 ? (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap gap-1 overflow-x-auto">
            <Button
              type="button"
              tamanho="pequeno"
              variante={!dataAtual ? "primario" : "contorno"}
              onClick={() =>
                navegar((p) => {
                  p.delete("data");
                  p.delete("page");
                })
              }
            >
              Todas as datas
            </Button>
            {datasOrdenadas.map(([data, qtd]) => (
              <Button
                key={data}
                type="button"
                tamanho="pequeno"
                variante={dataAtual === data ? "primario" : "contorno"}
                onClick={() =>
                  navegar((p) => {
                    p.set("data", data);
                    p.delete("page");
                  })
                }
              >
                {formatarData(data)} ({qtd})
              </Button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { v: "", r: "Turno: Todos" },
              { v: "MANHA", r: "Manhã" },
              { v: "TARDE", r: "Tarde" },
            ].map((t) => (
              <Button
                key={t.v || "todos"}
                type="button"
                tamanho="pequeno"
                variante={periodoAtual === t.v ? "primario" : "contorno"}
                onClick={() =>
                  navegar((p) => {
                    if (t.v) p.set("periodo", t.v);
                    else p.delete("periodo");
                    p.delete("page");
                  })
                }
              >
                {t.r}
              </Button>
            ))}
          </div>
        </div>
      ) : null}

      {aba === "pendentes" ? (
        <div className="flex flex-wrap gap-2">
          {[
            { v: "", r: "Tipo: Todos" },
            { v: "CLIENTE", r: "Cliente" },
            { v: "TECNICA", r: "Técnica" },
          ].map((t) => (
            <Button
              key={t.v || "todos"}
              type="button"
              tamanho="pequeno"
              variante={tipoPendenciaAtual === t.v ? "primario" : "contorno"}
              onClick={() =>
                navegar((p) => {
                  if (t.v) p.set("tipo_pendencia", t.v);
                  else p.delete("tipo_pendencia");
                  p.delete("page");
                })
              }
            >
              {t.r}
            </Button>
          ))}
          {motivosPendentes.length > 0 ? (
            <select
              className="h-8 rounded-lg border border-border bg-background px-2 text-sm"
              value={motivoAtual}
              onChange={(e) =>
                navegar((p) => {
                  if (e.target.value) p.set("motivo", e.target.value);
                  else p.delete("motivo");
                  p.delete("page");
                })
              }
              aria-label="Motivo de pendência"
            >
              <option value="">Todos os motivos</option>
              {motivosPendentes.map((m) => (
                <option key={m.id} value={String(m.id)}>
                  {m.nome} ({m.count})
                </option>
              ))}
            </select>
          ) : null}
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <span>
          {total} registro{total === 1 ? "" : "s"} · página {page}/{totalPages}
        </span>
        <div className="ml-auto flex gap-1">
          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            disabled={page <= 1 || pendente}
            onClick={() =>
              navegar((p) => {
                p.set("page", "1");
              })
            }
          >
            «
          </Button>
          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            disabled={page <= 1 || pendente}
            onClick={() =>
              navegar((p) => {
                p.set("page", String(page - 1));
              })
            }
          >
            ‹
          </Button>
          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            disabled={page >= totalPages || pendente}
            onClick={() =>
              navegar((p) => {
                p.set("page", String(page + 1));
              })
            }
          >
            ›
          </Button>
          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            disabled={page >= totalPages || pendente}
            onClick={() =>
              navegar((p) => {
                p.set("page", String(totalPages));
              })
            }
          >
            »
          </Button>
        </div>
      </div>

      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhuma venda nesta visão da esteira.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs tracking-wide text-muted-foreground uppercase">
              <tr>
                <th className="px-3 py-2 font-medium">Cliente</th>
                <th className="px-3 py-2 font-medium">OS</th>
                <th className="px-3 py-2 font-medium">Vendedor</th>
                <th className="px-3 py-2 font-medium">Status</th>
                <th className="px-3 py-2 font-medium">Pendência / Agend.</th>
                <th className="px-3 py-2 font-medium">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {itens.map((item) => (
                <tr key={item.id} className={cn("hover:bg-muted/40")}>
                  <td className="px-3 py-2">
                    <Link
                      href={`/t/${slug}/esteira/${item.id}`}
                      className="font-medium hover:underline"
                    >
                      {item.cliente_nome_razao_social || `Venda #${item.id}`}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      {item.cliente_cpf_cnpj || "—"} · {item.telefone1 || "—"}
                    </p>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{item.ordem_servico || "—"}</td>
                  <td className="px-3 py-2">{item.vendedor_nome || "—"}</td>
                  <td className="px-3 py-2">
                    <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium">
                      {nomeStatusEsteira(item)}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">
                    {item.data_agendamento
                      ? `${formatarData(item.data_agendamento)}${item.periodo_agendamento ? ` · ${item.periodo_agendamento}` : ""}`
                      : nomeMotivoPendencia(item)}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/t/${slug}/esteira/${item.id}`}
                        className="text-xs underline-offset-2 hover:underline"
                      >
                        Abrir
                      </Link>
                      <AcaoLinha
                        slug={slug}
                        vendaId={item.id}
                        rotulo="Antecipar?"
                        action={enviarPossoAntecipar}
                      />
                      <AcaoLinha
                        slug={slug}
                        vendaId={item.id}
                        rotulo="Reagendar?"
                        action={enviarPossoReagendar}
                      />
                      <AcaoLinha
                        slug={slug}
                        vendaId={item.id}
                        rotulo="Nio"
                        action={nioReagendamentoUnitario}
                      />
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
