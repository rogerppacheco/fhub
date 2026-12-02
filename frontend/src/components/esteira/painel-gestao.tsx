"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { GestaoAproveitamento } from "@/lib/esteira-modelos";

type Props = {
  slug: string;
  dados: GestaoAproveitamento;
  mesAtual?: string;
};

export function PainelGestaoEsteira({ slug, dados, mesAtual = "" }: Props) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [mes, setMes] = useState(mesAtual || dados.mes_referencia || "");
  const resumo = dados.resumo ?? {};

  function aplicar() {
    const params = new URLSearchParams({ aba: "gestao" });
    if (mes) params.set("mes", mes);
    startTransition(() => {
      router.push(`/t/${slug}/esteira?${params}`);
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Mês referência</span>
          <Input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className="h-9" />
        </label>
        <Button type="button" tamanho="pequeno" onClick={aplicar} disabled={pendente}>
          Filtrar
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          ["Abertas", resumo.total_abertas],
          ["Instaladas", resumo.instaladas],
          ["Aproveitamento %", resumo.aproveitamento],
          ["Pendentes", resumo.pendentes],
          ["Agendadas", resumo.agendadas],
          ["Canceladas", resumo.canceladas],
        ].map(([rotulo, valor]) => (
          <div key={String(rotulo)} className="rounded-2xl border border-border bg-card px-4 py-3">
            <p className="text-xs tracking-wide text-muted-foreground uppercase">{rotulo}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{valor ?? 0}</p>
          </div>
        ))}
      </div>

      {(dados.pendencias_por_motivo?.length ?? 0) > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="min-w-full text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground uppercase">
              <tr>
                <th className="px-3 py-2 text-left">Tipo</th>
                <th className="px-3 py-2 text-left">Motivo</th>
                <th className="px-3 py-2 text-right">Qtd</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {dados.pendencias_por_motivo!.map((linha, i) => (
                <tr key={`${linha.motivo}-${i}`}>
                  <td className="px-3 py-2">{linha.tipo}</td>
                  <td className="px-3 py-2">{linha.motivo}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{linha.qtd}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {(dados.por_vendedor?.length ?? 0) > 0 ? (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="min-w-full text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground uppercase">
              <tr>
                <th className="px-3 py-2 text-left">Vendedor</th>
                <th className="px-3 py-2 text-right">Abertas</th>
                <th className="px-3 py-2 text-right">Instaladas</th>
                <th className="px-3 py-2 text-right">Aprov. %</th>
                <th className="px-3 py-2 text-right">Pend.</th>
                <th className="px-3 py-2 text-right">Agend.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {dados.por_vendedor!.map((v, i) => (
                <tr key={v.vendedor_id ?? i}>
                  <td className="px-3 py-2">{v.vendedor_nome || "—"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{v.abertas ?? 0}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{v.instaladas ?? 0}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{v.aproveitamento ?? 0}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{v.pendentes ?? 0}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{v.agendadas ?? 0}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  );
}
