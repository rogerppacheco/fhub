"use client";

import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { HistoricoPagamento, ItemHistoricoDetalhe } from "@/lib/comissao-modelos";

function dinheiro(v: unknown) {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function parseAnoMes(anoMes?: string): { ano: number; mes: number } | null {
  const partes = String(anoMes || "").split("/");
  if (partes.length !== 2) return null;
  const a = Number(partes[0]);
  const b = Number(partes[1]);
  // legado: "mes/ano" (ex. 12/2026)
  if (a >= 1 && a <= 12 && b >= 2000) return { mes: a, ano: b };
  if (b >= 1 && b <= 12 && a >= 2000) return { mes: b, ano: a };
  return null;
}

type Props = {
  slug: string;
  itens: HistoricoPagamento[];
};

export function ListaHistoricoPagamentos({ slug, itens }: Props) {
  const [detalhe, setDetalhe] = useState<{
    periodo: string;
    itens: ItemHistoricoDetalhe[];
  } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, start] = useTransition();

  function verDetalhe(row: HistoricoPagamento) {
    const ref = parseAnoMes(row.ano_mes);
    if (!ref) {
      setErro("Período inválido no histórico.");
      return;
    }
    setErro(null);
    start(async () => {
      try {
        const qs = new URLSearchParams({
          ano: String(ref.ano),
          mes: String(ref.mes),
        });
        const res = await fetch(`/t/${slug}/comissao/historico-detalhe?${qs}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          setErro("Não foi possível carregar o detalhe.");
          setDetalhe(null);
          return;
        }
        const dados = (await res.json()) as {
          periodo?: string;
          itens?: ItemHistoricoDetalhe[];
          erro?: string;
        };
        if (dados.erro) {
          setErro(dados.erro);
          setDetalhe(null);
          return;
        }
        const lista = dados.itens || [];
        if (lista.length === 0) {
          setErro("Não há itens de pagamento fechados para este período.");
          setDetalhe(null);
          return;
        }
        setDetalhe({
          periodo: dados.periodo || row.ano_mes || `${ref.mes}/${ref.ano}`,
          itens: lista,
        });
      } catch {
        setErro("Falha de rede ao carregar detalhe.");
        setDetalhe(null);
      }
    });
  }

  if (itens.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        Nenhum histórico de pagamento para o período.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-4 py-3 font-medium">Mês/Ano</th>
              <th className="px-4 py-3 text-right font-medium">Total pago (equipe)</th>
              <th className="px-4 py-3 text-right font-medium">Total recebido (ciclo)</th>
              <th className="px-4 py-3 text-right font-medium">Diferença</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Detalhe</th>
            </tr>
          </thead>
          <tbody>
            {itens.map((row, i) => (
              <tr key={`${row.ano_mes}-${i}`} className="border-t border-border">
                <td className="px-4 py-3 font-medium">{row.ano_mes || "—"}</td>
                <td className="px-4 py-3 text-right">{dinheiro(row.total_pago_equipe)}</td>
                <td className="px-4 py-3 text-right">{dinheiro(row.total_recebido_ciclo)}</td>
                <td className="px-4 py-3 text-right">{dinheiro(row.diferenca_pago_recebido)}</td>
                <td className="px-4 py-3">
                  <span
                    className={
                      String(row.status || "").toLowerCase() === "fechado"
                        ? "text-emerald-700 dark:text-emerald-300"
                        : "text-muted-foreground"
                    }
                  >
                    {row.status || "—"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    disabled={pendente}
                    onClick={() => verDetalhe(row)}
                  >
                    Ver
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {erro ? (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      ) : null}

      {detalhe ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <div className="border-b border-border px-4 py-3 text-sm font-medium">
            Pagamentos por vendedor ({detalhe.periodo})
          </div>
          <table className="w-full min-w-[560px] text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-4 py-2 font-medium">Vendedor</th>
                <th className="px-4 py-2 text-right font-medium">Pago</th>
                <th className="px-4 py-2 text-right font-medium">Recebido</th>
                <th className="px-4 py-2 text-right font-medium">Diferença</th>
              </tr>
            </thead>
            <tbody>
              {detalhe.itens.map((it, i) => (
                <tr key={String(it.vendedor_id ?? i)} className="border-t border-border">
                  <td className="px-4 py-2">{it.vendedor_nome || "—"}</td>
                  <td className="px-4 py-2 text-right">{dinheiro(it.total_pago)}</td>
                  <td className="px-4 py-2 text-right">{dinheiro(it.total_recebido)}</td>
                  <td className="px-4 py-2 text-right">{dinheiro(it.diferenca)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
