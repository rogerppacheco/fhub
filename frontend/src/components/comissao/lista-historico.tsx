"use client";

import { useState, useTransition } from "react";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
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
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Nenhum histórico de pagamento para o período.
      </p>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <AreaTabela>
        <TabelaOperacional className="min-w-[720px]">
          <CabecalhoTabela>
            <tr>
              <Th>Mês/Ano</Th>
              <Th className="text-right">Total pago (equipe)</Th>
              <Th className="text-right">Total recebido (ciclo)</Th>
              <Th className="text-right">Diferença</Th>
              <Th>Status</Th>
              <Th>Detalhe</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {itens.map((row, i) => (
              <LinhaTabela key={`${row.ano_mes}-${i}`}>
                <Td className="font-medium">{row.ano_mes || "—"}</Td>
                <Td className="text-right tabular-nums">{dinheiro(row.total_pago_equipe)}</Td>
                <Td className="text-right tabular-nums">{dinheiro(row.total_recebido_ciclo)}</Td>
                <Td className="text-right tabular-nums">{dinheiro(row.diferenca_pago_recebido)}</Td>
                <Td>
                  <BadgeStatus>{row.status || "—"}</BadgeStatus>
                </Td>
                <Td>
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    disabled={pendente}
                    onClick={() => verDetalhe(row)}
                  >
                    {pendente ? "Carregando…" : "Ver"}
                  </Button>
                </Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>

      {erro ? (
        <p role="alert" className="text-sm text-destructive">
          {erro}
        </p>
      ) : null}

      <Drawer
        aberto={Boolean(detalhe)}
        onAbertoChange={(proximo) => {
          if (!proximo) setDetalhe(null);
        }}
        titulo="Pagamentos por vendedor"
        subtitulo={detalhe ? detalhe.periodo : undefined}
        tamanho="lg"
        rotuloAcao="Fechar"
        onAcao={() => setDetalhe(null)}
      >
        {detalhe ? (
          <AreaTabela className="max-h-[60vh] flex-none">
            <TabelaOperacional className="min-w-[480px]">
              <CabecalhoTabela>
                <tr>
                  <Th>Vendedor</Th>
                  <Th className="text-right">Pago</Th>
                  <Th className="text-right">Recebido</Th>
                  <Th className="text-right">Diferença</Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {detalhe.itens.map((it, i) => (
                  <LinhaTabela key={String(it.vendedor_id ?? i)}>
                    <Td>{it.vendedor_nome || "—"}</Td>
                    <Td className="text-right tabular-nums">{dinheiro(it.total_pago)}</Td>
                    <Td className="text-right tabular-nums">{dinheiro(it.total_recebido)}</Td>
                    <Td className="text-right tabular-nums">{dinheiro(it.diferenca)}</Td>
                  </LinhaTabela>
                ))}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        ) : null}
      </Drawer>
    </div>
  );
}
