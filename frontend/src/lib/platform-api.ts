import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import type {
  PlatformAuditLogItem,
  PlatformDashboardData,
  PlatformInvoice,
  PlatformPlan,
  PlatformStripeStatus,
  PlatformTeamUser,
  PlatformTenant,
  PlatformWebhookLog,
} from "./platform-modelos";
import { COOKIE_ACESSO } from "./tokens";

async function obterToken(): Promise<string> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function carregarDashboardPlataforma(): Promise<PlatformDashboardData | null> {
  const token = await obterToken();
  const res = await chamarApi<PlatformDashboardData>("/api/platform/dashboard/", { token });
  if (res.status === 401) redirect("/sair");
  return res.ok ? res.dados : null;
}

export async function carregarTenantsEPlanos(filtros?: { q?: string; status?: string }): Promise<{
  tenants: PlatformTenant[];
  planos: PlatformPlan[];
}> {
  const token = await obterToken();
  const qs = new URLSearchParams();
  if (filtros?.q) qs.set("q", filtros.q);
  if (filtros?.status) qs.set("status", filtros.status);
  const sufixo = qs.toString() ? `?${qs.toString()}` : "";

  const [tenantsRes, planosRes] = await Promise.all([
    chamarApi<PlatformTenant[]>(`/api/platform/tenants/${sufixo}`, { token }),
    chamarApi<PlatformPlan[]>("/api/platform/plans/", { token }),
  ]);
  if (tenantsRes.status === 401 || planosRes.status === 401) redirect("/sair");

  return {
    tenants: tenantsRes.ok ? tenantsRes.dados : [],
    planos: planosRes.ok ? planosRes.dados : [],
  };
}

export async function carregarEquipePlataforma(): Promise<{
  equipe: PlatformTeamUser[];
  erro?: string;
}> {
  const token = await obterToken();
  const res = await chamarApi<PlatformTeamUser[]>("/api/platform/team/", { token });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return {
      equipe: [],
      erro: mensagemDeErro(res.dados) ?? "Não foi possível carregar a equipe da plataforma.",
    };
  }
  return { equipe: Array.isArray(res.dados) ? res.dados : [] };
}

export async function carregarBillingPlataforma(statusFatura?: string): Promise<{
  faturas: PlatformInvoice[];
  webhooks: PlatformWebhookLog[];
  tenants: PlatformTenant[];
  planos: PlatformPlan[];
  stripeStatus: PlatformStripeStatus;
}> {
  const token = await obterToken();
  const qs = statusFatura ? `?status=${encodeURIComponent(statusFatura)}` : "";
  const [invRes, whRes, tenRes, plRes, statusRes] = await Promise.all([
    chamarApi<PlatformInvoice[]>(`/api/platform/billing/invoices/${qs}`, { token }),
    chamarApi<PlatformWebhookLog[]>("/api/platform/billing/webhooks/", { token }),
    chamarApi<PlatformTenant[]>("/api/platform/tenants/", { token }),
    chamarApi<PlatformPlan[]>("/api/platform/plans/", { token }),
    chamarApi<PlatformStripeStatus>("/api/platform/billing/stripe-status/", { token }),
  ]);
  if (
    invRes.status === 401 ||
    whRes.status === 401 ||
    tenRes.status === 401 ||
    plRes.status === 401 ||
    statusRes.status === 401
  ) {
    redirect("/sair");
  }
  return {
    faturas: invRes.ok ? invRes.dados : [],
    webhooks: whRes.ok ? whRes.dados : [],
    tenants: tenRes.ok ? tenRes.dados : [],
    planos: plRes.ok ? plRes.dados : [],
    stripeStatus: statusRes.ok
      ? statusRes.dados
      : { configured: false, mode: "unconfigured", webhook_configured: false },
  };
}

export async function carregarAuditLogsPlataforma(tenantSlug?: string): Promise<PlatformAuditLogItem[]> {
  const token = await obterToken();
  const qs = tenantSlug ? `?tenant_slug=${encodeURIComponent(tenantSlug)}` : "";
  const res = await chamarApi<PlatformAuditLogItem[]>(`/api/platform/audit-logs/${qs}`, { token });
  if (res.status === 401) redirect("/sair");
  return res.ok ? res.dados : [];
}
