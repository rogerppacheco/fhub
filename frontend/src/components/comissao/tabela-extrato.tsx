"use client";

import { useMemo, useState } from "react";

import {
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import type { LinhaExtratoFolha } from "@/lib/comissao-modelos";

const COLS: { key: keyof LinhaExtratoFolha | string; label: string; filter: "text" | "select" }[] = [
  { key: "nome", label: "NOME", filter: "text" },
  { key: "dacc", label: "DACC", filter: "select" },
  { key: "cnpj", label: "CNPJ", filter: "select" },
  { key: "classificacao_mei", label: "MEI/NMEI", filter: "select" },
  { key: "plano", label: "PLANO", filter: "text" },
  { key: "dt_pedido", label: "DT PEDIDO", filter: "text" },
  { key: "dt_inst", label: "DT INST", filter: "text" },
  { key: "os", label: "OS", filter: "text" },
  { key: "situacao", label: "SITUAÇÃO", filter: "text" },
  { key: "churn", label: "CHURN", filter: "select" },
  { key: "adiantada", label: "ADIANT.", filter: "select" },
  { key: "valor_comissao", label: "COMISSÃO", filter: "text" },
  { key: "comissao_tipo", label: "TIPO COMISSÃO", filter: "text" },
];

function normaliza(txt: unknown) {
  return String(txt ?? "")
    .trim()
    .toUpperCase();
}

function blocoInfo(e: LinhaExtratoFolha) {
  const situacao = normaliza(e.situacao);
  const isChurn = normaliza(e.churn) === "SIM";
  const isCancelada = situacao.includes("CANCELADA");
  if (situacao === "INSTALADA" && !isChurn) return 0;
  if (situacao === "INSTALADA" && isChurn) return 1;
  if (isCancelada) return 2;
  return 3;
}

const TITULOS_BLOCO = ["INSTALADAS", "INSTALADAS COM CHURN", "CANCELADAS", "DEMAIS STATUS"];

function dinheiro(v: unknown) {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function parseBrDate(dt: unknown) {
  const s = String(dt ?? "").trim();
  const p = s.split("/");
  if (p.length !== 3) return "9999-99-99";
  const [dd, mm, yyyy] = p;
  return `${yyyy.padStart(4, "0")}-${mm.padStart(2, "0")}-${dd.padStart(2, "0")}`;
}

function valorCelula(e: LinhaExtratoFolha, key: string) {
  if (key === "classificacao_mei") return normaliza(e.classificacao_mei || "-");
  if (key === "valor_comissao") return e.valor_comissao != null ? String(e.valor_comissao) : "";
  return String((e as Record<string, unknown>)[key] ?? "");
}

export function TabelaExtratoFolha({
  extrato,
  onExportExcel,
}: {
  extrato: LinhaExtratoFolha[];
  onExportExcel?: () => void;
}) {
  const [filtros, setFiltros] = useState<Record<string, string>>({});

  const blocos = useMemo(() => {
    const buckets: LinhaExtratoFolha[][] = [[], [], [], []];
    for (const e of extrato) {
      buckets[blocoInfo(e)].push(e);
    }
    for (const b of buckets) {
      b.sort((a, c) => {
        const d = parseBrDate(a.dt_pedido).localeCompare(parseBrDate(c.dt_pedido));
        if (d !== 0) return d;
        return String(a.nome || "").localeCompare(String(c.nome || ""));
      });
    }
    return buckets;
  }, [extrato]);

  function passaFiltro(e: LinhaExtratoFolha) {
    for (const [key, raw] of Object.entries(filtros)) {
      const f = raw.trim().toUpperCase();
      if (!f) continue;
      const val = valorCelula(e, key).toUpperCase();
      if (!val.includes(f)) return false;
    }
    return true;
  }

  if (extrato.length === 0) {
    return (
      <p className="border-t border-border px-4 py-6 text-center text-sm text-muted-foreground">
        Sem linhas de extrato para este vendedor no período.
      </p>
    );
  }

  return (
    <div className="border-t border-border">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm text-muted-foreground">
        <span className="font-medium">Extrato ({extrato.length} vendas)</span>
        <div className="flex flex-wrap gap-1.5">
          {onExportExcel ? (
            <Button type="button" tamanho="pequeno" variante="contorno" onClick={onExportExcel}>
              Excel
            </Button>
          ) : null}
          <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setFiltros({})}>
            Limpar filtros
          </Button>
        </div>
      </div>
      <div className="max-h-[28rem] w-full overflow-x-auto overflow-y-auto">
        <TabelaOperacional className="min-w-[960px] text-xs">
          <CabecalhoTabela>
            <tr>
              {COLS.map((c) => (
                <Th key={c.key} className="px-2">
                  {c.label}
                </Th>
              ))}
            </tr>
            <tr>
              {COLS.map((c) => (
                <Th key={`f-${c.key}`} className="px-1 pb-2 font-normal normal-case">
                  {c.filter === "select" ? (
                    <select
                      className="h-control-compact w-full min-w-[4.5rem] rounded border border-input bg-card px-1 text-xs"
                      value={filtros[c.key] || ""}
                      onChange={(e) =>
                        setFiltros((prev) => ({ ...prev, [c.key]: e.target.value }))
                      }
                    >
                      <option value="">Todos</option>
                      {c.key === "classificacao_mei" ? (
                        <>
                          <option value="MEI">MEI</option>
                          <option value="NMEI">NMEI</option>
                          <option value="-">-</option>
                        </>
                      ) : (
                        <>
                          <option value="SIM">SIM</option>
                          <option value="NÃO">NÃO</option>
                          <option value="-">-</option>
                        </>
                      )}
                    </select>
                  ) : (
                    <input
                      className="h-control-compact w-full min-w-[4rem] rounded border border-input bg-card px-1 text-xs"
                      placeholder="Filtrar…"
                      value={filtros[c.key] || ""}
                      onChange={(e) =>
                        setFiltros((prev) => ({ ...prev, [c.key]: e.target.value }))
                      }
                    />
                  )}
                </Th>
              ))}
            </tr>
          </CabecalhoTabela>
          <tbody>
            {blocos.map((itens, bi) => {
              const filtrados = itens.filter(passaFiltro);
              if (filtrados.length === 0) return null;
              return (
                <BlocoExtrato key={bi} titulo={TITULOS_BLOCO[bi]} itens={filtrados} />
              );
            })}
          </tbody>
        </TabelaOperacional>
      </div>
    </div>
  );
}

function BlocoExtrato({ titulo, itens }: { titulo: string; itens: LinhaExtratoFolha[] }) {
  return (
    <>
      <tr className="bg-muted/60">
        <td colSpan={COLS.length} className="px-2 py-1.5 font-semibold">
          {titulo} — {itens.length} venda(s)
        </td>
      </tr>
      {itens.map((e, i) => {
        const situacao = normaliza(e.situacao);
        const isChurn = normaliza(e.churn) === "SIM";
        const isCancelada = situacao.includes("CANCELADA");
        const isInstalada = situacao === "INSTALADA";
        const isVerde = isInstalada && !isChurn;
        const isAdiant = normaliza(e.adiantada) === "SIM";
        const rowTone =
          isChurn || isCancelada
            ? "bg-red-50 text-red-950 dark:bg-red-950/30 dark:text-red-100"
            : isVerde
              ? "bg-emerald-50 text-emerald-950 dark:bg-emerald-950/30 dark:text-emerald-100"
              : "bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-100";
        const adiantRing = isVerde && isAdiant ? " outline outline-1 outline-sky-400/60" : "";
        return (
          <LinhaTabela
            key={String(e.venda_id ?? `${e.os}-${i}`)}
            className={`border-border/60 ${rowTone}${adiantRing}`}
          >
            <Td className="px-2 py-1">{e.nome || ""}</Td>
            <Td className="px-2 py-1">{e.dacc || ""}</Td>
            <Td className="px-2 py-1">{e.cnpj || ""}</Td>
            <Td className="px-2 py-1 text-center">{normaliza(e.classificacao_mei || "-")}</Td>
            <Td className="px-2 py-1">{e.plano || ""}</Td>
            <Td className="px-2 py-1">{e.dt_pedido || ""}</Td>
            <Td className="px-2 py-1">{e.dt_inst || ""}</Td>
            <Td className="px-2 py-1">{e.os || ""}</Td>
            <Td className="px-2 py-1">{e.situacao || ""}</Td>
            <Td className="px-2 py-1">{e.churn || ""}</Td>
            <Td className="px-2 py-1 text-center">{e.adiantada || "-"}</Td>
            <Td className="px-2 py-1 text-right">{dinheiro(e.valor_comissao)}</Td>
            <Td className="px-2 py-1">{e.comissao_tipo || ""}</Td>
          </LinhaTabela>
        );
      })}
    </>
  );
}
