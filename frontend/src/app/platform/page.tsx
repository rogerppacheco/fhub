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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard Executivo SaaS</h1>
          <p className="text-sm text-muted-foreground">
            Visão consolidada de receita recorrente, base de tenants e inadimplência.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/platform/tenants"
            className="inline-flex h-control-form items-center gap-2 rounded-lg border border-border bg-card px-3.5 text-sm font-medium hover:bg-muted"
          >
            <Building2 className="size-4" />
            Gerenciar Empresas
          </Link>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => {
          const Icone = c.icone;
          return (
            <div key={c.titulo} className="rounded-2xl border border-border bg-card p-5">
              <div className="flex items-center justify-between text-xs font-medium text-muted-foreground">
                <span>{c.titulo}</span>
                <Icone className="size-4 text-primary" />
              </div>
              <p className="mt-2 text-2xl font-bold tracking-tight">{c.valor}</p>
              <p className="mt-1 text-xs text-muted-foreground">{c.sub}</p>
            </div>
          );
        })}
      </div>

      <section className="space-y-3">
        <h2 className="text-base font-semibold">Auditoria Recente da Plataforma</h2>
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5">Data/Hora</th>
                <th className="px-4 py-2.5">Ação</th>
                <th className="px-4 py-2.5">Operador</th>
                <th className="px-4 py-2.5">Tenant</th>
                <th className="px-4 py-2.5">IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.slice(0, 15).map((item) => (
                <tr key={item.id}>
                  <td className="px-4 py-2.5 text-xs text-muted-foreground">
                    {formatarDataHoraBR(item.timestamp)}
                  </td>
                  <td className="px-4 py-2.5">
                    <Badge tom="neutro">{item.acao}</Badge>
                  </td>
                  <td className="px-4 py-2.5 text-xs">{item.usuario_username || "sistema"}</td>
                  <td className="px-4 py-2.5 text-xs">{item.tenant_nome || "—"}</td>
                  <td className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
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
