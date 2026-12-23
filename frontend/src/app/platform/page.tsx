import { AlertTriangle, Building2, CheckCircle2, DollarSign, Sparkles } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { carregarAuditLogsPlataforma, carregarDashboardPlataforma } from "@/lib/platform-api";
import { formatarDataHoraBR, formatarMoedaBRL } from "@/lib/platform-modelos";
import { exigirPlataforma } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Dashboard SaaS",
};

async function ConteudoDashboard() {
  await exigirPlataforma({ somenteAdmin: true });
  const [dashboard, logs] = await Promise.all([
    carregarDashboardPlataforma(),
    carregarAuditLogsPlataforma(),
  ]);

  if (!dashboard) {
    return (
      <div className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
        Não foi possível carregar os indicadores financeiros da plataforma.
      </div>
    );
  }

  const cards = [
    {
      titulo: "MRR (Receita Recorrente Mensal)",
      valor: formatarMoedaBRL(dashboard.mrr),
      sub: `Recebido no mês: ${formatarMoedaBRL(dashboard.recebido_mes)}`,
      icone: DollarSign,
    },
    {
      titulo: "Tenants Ativos",
      valor: String(dashboard.tenants.ativos),
      sub: `Total cadastrados: ${dashboard.tenants.total}`,
      icone: CheckCircle2,
    },
    {
      titulo: "Em Período de Teste (Trial)",
      valor: String(dashboard.tenants.trial),
      sub: `Suspensos: ${dashboard.tenants.suspended} · Cancelados: ${dashboard.tenants.canceled}`,
      icone: Sparkles,
    },
    {
      titulo: "Inadimplência do Mês",
      valor: formatarMoedaBRL(dashboard.inadimplencia_mes.valor),
      sub: `${dashboard.inadimplencia_mes.quantidade} fatura(s) em aberto · ${dashboard.tenants.past_due} tenant(s) PAST_DUE`,
      icone: AlertTriangle,
    },
  ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <h1 className="text-base font-semibold tracking-tight">Dashboard Executivo SaaS</h1>
        <Link
          href="/platform/tenants"
          className="inline-flex h-control-compact items-center gap-1.5 rounded-md border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
        >
          <Building2 className="size-3.5" />
          Gerenciar Empresas
        </Link>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => {
          const Icone = c.icone;
          return (
            <div key={c.titulo} className="rounded-lg border border-border bg-card px-3 py-2">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-muted-foreground">
                <span className="truncate">{c.titulo}</span>
                <Icone className="size-3.5 shrink-0 text-primary" />
              </div>
              <p className="mt-0.5 text-lg font-bold tracking-tight tabular-nums">{c.valor}</p>
              <p className="truncate text-[11px] text-muted-foreground">{c.sub}</p>
            </div>
          );
        })}
      </div>

      <section className="space-y-1.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Auditoria Recente da Plataforma
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            Últimos {Math.min(logs.length, 15)} eventos
          </span>
        </div>

        {/* Cards mobile (< md) */}
        <ul className="space-y-2 md:hidden">
          {logs.slice(0, 15).map((item) => (
            <li
              key={item.id}
              className="rounded-lg border border-border bg-card p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <Badge tom="neutro">{item.acao}</Badge>
                <span className="text-muted-foreground tabular-nums">
                  {formatarDataHoraBR(item.timestamp)}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1 text-muted-foreground">
                <span>
                  Operador: <strong className="text-foreground">{item.usuario_username || "sistema"}</strong>
                </span>
                <span>Tenant: {item.tenant_nome || "—"}</span>
              </div>
            </li>
          ))}
          {logs.length === 0 ? (
            <li className="rounded-lg border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              Nenhum evento auditado ainda.
            </li>
          ) : null}
        </ul>

        {/* Tabela desktop (>= md) com sticky thead */}
        <div className="hidden max-h-[calc(100dvh-265px)] overflow-auto rounded-xl border border-border bg-card md:block">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 text-xs uppercase text-muted-foreground backdrop-blur">
              <tr>
                <th className="px-3.5 py-2.5">Data/Hora</th>
                <th className="px-3.5 py-2.5">Ação</th>
                <th className="px-3.5 py-2.5">Operador</th>
                <th className="px-3.5 py-2.5">Tenant</th>
                <th className="px-3.5 py-2.5">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.slice(0, 15).map((item) => (
                <tr key={item.id} className="hover:bg-muted/30">
                  <td className="px-3.5 py-2 text-xs text-muted-foreground tabular-nums">
                    {formatarDataHoraBR(item.timestamp)}
                  </td>
                  <td className="px-3.5 py-2">
                    <Badge tom="neutro">{item.acao}</Badge>
                  </td>
                  <td className="px-3.5 py-2 text-xs">{item.usuario_username || "sistema"}</td>
                  <td className="px-3.5 py-2 text-xs">{item.tenant_nome || "—"}</td>
                  <td className="px-3.5 py-2 font-mono text-xs text-muted-foreground">
                    {item.ip || "—"}
                  </td>
                </tr>
              ))}
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                    Nenhum evento auditado ainda.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

export default function PlatformDashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <Skeleton className="h-8 w-64" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-28 rounded-2xl" />
            ))}
          </div>
        </div>
      }
    >
      <ConteudoDashboard />
    </Suspense>
  );
}
