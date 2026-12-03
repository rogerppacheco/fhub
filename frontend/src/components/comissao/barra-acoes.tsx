"use client";

import { useActionState, useState } from "react";

import { FechamentoMesComissao } from "@/components/comissao/fechamento-mes";
import { TabelaExtratoFolha } from "@/components/comissao/tabela-extrato";
import { Button } from "@/components/ui/button";
import { enviarFolhaWhatsApp } from "@/lib/acoes-comissao";
import type { EstadoAcaoComissao, LinhaExtratoFolha, VendedorFolha } from "@/lib/comissao-modelos";

const INICIAL: EstadoAcaoComissao = {};

function dinheiro(v: unknown) {
  const n = Number(v ?? 0);
  if (!Number.isFinite(n)) return "—";
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

type Props = {
  slug: string;
  mes: number;
  ano: number;
  vendedores: VendedorFolha[];
  periodo?: string;
  statusFechamento: "Fechado" | "Aberto";
};

export function BarraAcoesFolha({
  slug,
  mes,
  ano,
  vendedores,
  periodo,
  statusFechamento,
}: Props) {
  const [vendedorId, setVendedorId] = useState(
    () => String(vendedores[0]?.vendedor_id ?? ""),
  );
  const [selecionados, setSelecionados] = useState<string[]>([]);
  const [estWpp, acaoWpp, pendWpp] = useActionState(enviarFolhaWhatsApp, INICIAL);

  const atual = vendedores.find((v) => String(v.vendedor_id) === vendedorId) ?? vendedores[0];
  const resumo = atual?.resumo || {};
  const planos = resumo.por_plano || [];
  const extrato = (atual?.extrato || []) as LinhaExtratoFolha[];
  const totalLiquido = vendedores.reduce(
    (acc, v) => acc + Number(v.resumo?.liquido ?? 0),
    0,
  );

  function exportar(tipo: string) {
    const params = new URLSearchParams({
      tipo,
      ano: String(ano),
      mes: String(mes),
    });
    const ids =
      selecionados.length > 0
        ? selecionados
        : vendedorId
          ? [vendedorId]
          : [];
    if (ids.length) params.set("vendedores_ids", ids.join(","));
    window.open(`/t/${slug}/comissao/exportar?${params}`, "_blank");
  }

  if (vendedores.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        Nenhum dado de folha para {periodo || `${mes}/${ano}`}.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <FechamentoMesComissao
        slug={slug}
        mes={mes}
        ano={ano}
        status={statusFechamento}
        totalLiquido={totalLiquido}
      />

      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Vendedor com venda no mês</span>
          <select
            className="min-w-[200px] rounded-lg border border-border bg-background px-3 py-2 text-sm"
            value={vendedorId}
            onChange={(e) => setVendedorId(e.target.value)}
          >
            {vendedores.map((v) => (
              <option key={String(v.vendedor_id)} value={String(v.vendedor_id)}>
                {v.vendedor_nome || v.username || `#${v.vendedor_id}`}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Envio em lote</span>
          <select
            multiple
            size={3}
            className="min-w-[260px] rounded-lg border border-border bg-background px-3 py-1 text-sm"
            value={selecionados}
            onChange={(e) =>
              setSelecionados(Array.from(e.target.selectedOptions, (o) => o.value))
            }
          >
            {vendedores.map((v) => (
              <option key={`m-${v.vendedor_id}`} value={String(v.vendedor_id)}>
                {v.vendedor_nome || v.username || `#${v.vendedor_id}`}
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-wrap gap-2">
          <form action={acaoWpp}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="ano" value={ano} />
            <input type="hidden" name="mes" value={mes} />
            <input type="hidden" name="vendedor_id" value={vendedorId} />
            <input type="hidden" name="vendedores_ids" value={selecionados.join(",")} />
            <Button type="submit" tamanho="pequeno" disabled={pendWpp}>
              {pendWpp ? "Enviando…" : "WhatsApp"}
            </Button>
          </form>
          <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => exportar("pdf")}>
            Exportar PDF
          </Button>
          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            onClick={() => exportar("excel-resumo")}
          >
            Excel Resumo
          </Button>
          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            onClick={() => exportar("excel-extrato")}
          >
            Excel Extrato
          </Button>
        </div>
      </div>

      {estWpp.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {estWpp.erro}
        </p>
      ) : null}
      {estWpp.ok ? (
        <p role="status" className="text-sm text-muted-foreground">
          {estWpp.detalhe || "Enviado"}
        </p>
      ) : null}

      <p className="text-sm font-medium text-muted-foreground">
        Período: {periodo || `${String(mes).padStart(2, "0")}/${ano}`}
      </p>

      <article className="overflow-hidden rounded-2xl border border-border bg-card">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-4 py-3">
          <h2 className="font-semibold">
            {atual?.vendedor_nome || atual?.username || `Vendedor #${atual?.vendedor_id}`}
          </h2>
          <div className="flex flex-wrap gap-1 text-xs">
            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-primary">
              {resumo.origem_valores === "manual" ||
              String(resumo.faixa_aplicada || "").toLowerCase().includes("vendedor")
                ? "Origem: Regras por vendedor"
                : `Faixa: ${resumo.faixa_aplicada || "—"}`}
            </span>
            {resumo.total_qtd_vendas_folha != null ? (
              <span className="rounded-md bg-muted px-2 py-0.5">
                Instalados: {resumo.total_qtd_vendas_folha}
              </span>
            ) : null}
          </div>
        </header>

        {(resumo.alertas_folha || []).length > 0 ? (
          <div className="border-b border-border bg-amber-50 px-4 py-2 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-100">
            <strong>Atenção — adiantamento sábado sem data de abertura da O.S.</strong>
            <ul className="mt-1 list-disc pl-5">
              {(resumo.alertas_folha || []).map((a) => (
                <li key={String(a.venda_id)}>
                  #{a.venda_id} OS {a.os || "—"} — {a.nome || "Cliente"} ({a.situacao || "—"})
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/50 text-left">
              <tr>
                <th className="px-3 py-2 font-medium">Plano</th>
                <th className="px-3 py-2 text-center font-medium">Qtd a pagar</th>
                <th className="px-3 py-2 text-center font-medium">Qtd antecipada</th>
                <th className="px-3 py-2 text-right font-medium">Já adiant.</th>
                <th className="px-3 py-2 text-right font-medium">Unit.</th>
                <th className="px-3 py-2 text-right font-medium">Total</th>
                <th className="px-3 py-2 text-right font-medium">Comissão</th>
              </tr>
            </thead>
            <tbody>
              {planos.map((p, i) => {
                const nome = String(p.plano_nome || p.plano || p.nome || `Plano ${i + 1}`);
                const qtdAnt = Number(p.qtd_antecipada || 0);
                const valAdiant = Number(p.valor_total_antecipado || 0);
                const valComp = Number(p.valor_total_complemento_sabado || 0);
                if (
                  !(
                    Number(p.qtd_instalada_a_pagar || 0) > 0 ||
                    qtdAnt > 0 ||
                    Number(p.valor_total_instalados || 0) > 0 ||
                    valAdiant > 0 ||
                    valComp > 0
                  )
                ) {
                  return null;
                }
                return (
                  <tr key={`${nome}-${i}`} className="border-t border-border">
                    <td className="px-3 py-2">{nome}</td>
                    <td className="px-3 py-2 text-center">{p.qtd_instalada_a_pagar ?? 0}</td>
                    <td className="px-3 py-2 text-center">{qtdAnt}</td>
                    <td className="px-3 py-2 text-right text-sky-700 dark:text-sky-300">
                      {qtdAnt > 0
                        ? valComp !== 0
                          ? `${dinheiro(valAdiant)} + ${dinheiro(valComp)} comp.`
                          : dinheiro(valAdiant)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {p.valor_unitario_instalados != null
                        ? dinheiro(p.valor_unitario_instalados)
                        : "—"}
                    </td>
                    <td className="px-3 py-2 text-right">{dinheiro(p.valor_total_instalados)}</td>
                    <td className="px-3 py-2 text-right font-medium">{dinheiro(p.comissao_total)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="grid gap-2 border-t border-border px-4 py-3 text-sm sm:grid-cols-2 lg:grid-cols-5">
          <div>
            Comissão: <strong>{dinheiro(resumo.comissao_total_geral)}</strong>
          </div>
          {Number(resumo.complemento_sabado_total || 0) !== 0 ? (
            <div className="text-emerald-700 dark:text-emerald-300">
              Compl. sábado: + {dinheiro(resumo.complemento_sabado_total)}
            </div>
          ) : null}
          <div className="text-destructive">
            Descontos: − {dinheiro(resumo.total_descontos)}
          </div>
          <div className="text-emerald-700 dark:text-emerald-300">
            Bônus: + {dinheiro(resumo.total_bonus)}
          </div>
          <div>
            Líquido:{" "}
            <strong className="text-base text-emerald-700 dark:text-emerald-300">
              {dinheiro(resumo.liquido)}
            </strong>
          </div>
        </div>

        {(resumo.detalhes_descontos || []).length > 0 ? (
          <div className="border-t border-border px-4 py-3 text-sm">
            <p className="mb-2 font-medium text-muted-foreground">Lançamentos descontados</p>
            <ul className="space-y-1">
              {(resumo.detalhes_descontos || []).map((d, i) => (
                <li key={i} className="flex justify-between gap-4 text-destructive">
                  <span>
                    {d.motivo || "Desconto"}
                    {d.quantidade != null && Number(d.quantidade) > 0
                      ? ` (${d.quantidade} un.)`
                      : ""}
                  </span>
                  <span>− {dinheiro(d.valor)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <TabelaExtratoFolha
          extrato={extrato}
          onExportExcel={() => exportar("excel-extrato")}
        />
      </article>
    </div>
  );
}
