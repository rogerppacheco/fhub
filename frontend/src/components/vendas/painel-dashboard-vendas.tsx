"use client";

import { BadgeStatus } from "@/components/auditoria/tabela-operacional";
import type { DashboardResumo } from "@/lib/vendas-modelos";

type Props = { resumo: DashboardResumo };

function num(v: unknown) {
  if (typeof v === "number") return v.toLocaleString("pt-BR");
  if (typeof v === "string" && v) return v;
  return "—";
}

export function PainelDashboardVendas({ resumo }: Props) {
  const total = resumo.total ?? resumo.registradas ?? resumo.qtd_total;
  const instaladas = resumo.instaladas ?? resumo.qtd_instaladas;
  const comissao = resumo.comissao ?? resumo.valor_comissao;
  const fatReal = resumo.fat_real ?? resumo.receita_real ?? resumo.dir_fat_real;
  const fatProj = resumo.fat_proj ?? resumo.receita_proj ?? resumo.dir_fat_proj;
  const porStatus = Array.isArray(resumo.por_status)
    ? resumo.por_status
    : Array.isArray(resumo.status)
      ? (resumo.status as Array<{ nome: string; qtd: number }>)
      : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto">
      <div className="grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { rotulo: "Registradas", valor: num(total) },
          { rotulo: "Instaladas", valor: num(instaladas) },
          { rotulo: "Comissão", valor: num(comissao) },
          { rotulo: "Receita real / proj.", valor: `${num(fatReal)} / ${num(fatProj)}` },
        ].map((c) => (
          <div key={c.rotulo} className="rounded-lg border border-border bg-card px-3 py-2.5">
            <p className="text-xs tracking-wide text-muted-foreground uppercase">{c.rotulo}</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums">{c.valor}</p>
          </div>
        ))}
      </div>
      {porStatus.length > 0 ? (
        <div className="rounded-lg border border-border bg-card p-3">
          <h2 className="text-sm font-semibold">Por status</h2>
          <ul className="mt-2 divide-y divide-border">
            {porStatus.map((s, i) => (
              <li key={`${s.nome}-${i}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                <BadgeStatus>{s.nome}</BadgeStatus>
                <span className="tabular-nums text-muted-foreground">{s.qtd}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Resumo carregado. Detalhamento por status depende dos dados retornados pela API.
        </p>
      )}
    </div>
  );
}
