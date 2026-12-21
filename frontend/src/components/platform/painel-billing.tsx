"use client";

import { Copy, ExternalLink, FileText, Link2, Plus, Webhook, X } from "lucide-react";
import { useMemo, useState, useTransition } from "react";

import { Badge, type TomDoSelo } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { gerarLinkCheckoutTenant, salvarPlanoPlataforma } from "@/lib/acoes-platform";
import {
  formatarDataHoraBR,
  formatarMoedaBRL,
  type PlatformInvoice,
  type PlatformPlan,
  type PlatformTenant,
  type PlatformWebhookLog,
} from "@/lib/platform-modelos";

function tomFatura(status: string): TomDoSelo {
  if (status === "PAID") return "positivo";
  if (status === "OPEN") return "alerta";
  if (status === "UNCOLLECTIBLE") return "negativo";
  return "neutro";
}

function tomWebhook(status: string): TomDoSelo {
  if (status === "PROCESSED") return "positivo";
  if (status === "FAILED") return "negativo";
  return "neutro";
}

export function PainelBillingPlataforma({
  faturas,
  webhooks,
  tenants,
  planos,
}: {
  faturas: PlatformInvoice[];
  webhooks: PlatformWebhookLog[];
  tenants: PlatformTenant[];
  planos: PlatformPlan[];
}) {
  const [aba, setAba] = useState<"faturas" | "planos" | "webhooks">("faturas");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [pendente, iniciarTransicao] = useTransition();
  const [feedback, setFeedback] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  // Gerar Link de Checkout para um Tenant
  const [tenantCheckout, setTenantCheckout] = useState(tenants[0]?.slug || "");
  const [planoCheckout, setPlanoCheckout] = useState(planos[0] ? String(planos[0].id) : "");
  const [checkoutUrlGerado, setCheckoutUrlGerado] = useState<string | null>(null);

  // Modal Plano SaaS
  const [modalPlano, setModalPlano] = useState(false);
  const [editandoPlano, setEditandoPlano] = useState<PlatformPlan | null>(null);
  const [pNome, setPNome] = useState("");
  const [pPreco, setPPreco] = useState("0.00");
  const [pMaxUsers, setPMaxUsers] = useState("20");
  const [pProductId, setPProductId] = useState("");
  const [pPriceId, setPPriceId] = useState("");
  const [pCarencia, setPCarencia] = useState("5");
  const [pFeatures, setPFeatures] = useState("{}");

  const faturasFiltradas = useMemo(
    () => (filtroStatus ? faturas.filter((f) => f.status === filtroStatus) : faturas),
    [faturas, filtroStatus],
  );

  function abrirPlanoModal(plano: PlatformPlan | null) {
    setEditandoPlano(plano);
    setPNome(plano?.nome || "");
    setPPreco(plano?.preco_mensal || "299.90");
    setPMaxUsers(String(plano?.max_usuarios ?? 20));
    setPProductId(plano?.stripe_product_id || "");
    setPPriceId(plano?.stripe_price_id || "");
    setPCarencia(String(plano?.dias_carencia_padrao ?? 5));
    setPFeatures(JSON.stringify(plano?.features ?? {}, null, 2));
    setModalPlano(true);
  }

  function salvarPlano(e: React.FormEvent) {
    e.preventDefault();
    let featuresObj: Record<string, unknown> = {};
    try {
      featuresObj = JSON.parse(pFeatures || "{}");
    } catch {
      setFeedback({ tipo: "erro", texto: "JSON de features inválido." });
      return;
    }
    iniciarTransicao(async () => {
      const res = await salvarPlanoPlataforma(editandoPlano?.id ?? null, {
        nome: pNome,
        preco_mensal: pPreco,
        max_usuarios: Number(pMaxUsers),
        stripe_product_id: pProductId,
        stripe_price_id: pPriceId,
        dias_carencia_padrao: Number(pCarencia) || 0,
        features: featuresObj,
      });
      if (res.erro) {
        setFeedback({ tipo: "erro", texto: res.erro });
        return;
      }
      setModalPlano(false);
      setFeedback({ tipo: "ok", texto: res.mensagem || "Plano salvo." });
    });
  }

  function gerarCheckout() {
    if (!tenantCheckout) return;
    setFeedback(null);
    setCheckoutUrlGerado(null);
    iniciarTransicao(async () => {
      const res = await gerarLinkCheckoutTenant(
        tenantCheckout,
        planoCheckout ? Number(planoCheckout) : undefined,
      );
      if (res.erro) {
        setFeedback({ tipo: "erro", texto: res.erro });
        return;
      }
      setCheckoutUrlGerado(res.checkoutUrl || null);
      setFeedback({ tipo: "ok", texto: "Link de Checkout Stripe gerado com sucesso." });
    });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Faturamento & Stripe</h1>
          <p className="text-sm text-muted-foreground">
            Controle de faturas SaaS, links de Checkout Stripe, planos e logs de webhook idempotentes.
          </p>
        </div>
        <Button type="button" onClick={() => abrirPlanoModal(null)}>
          <Plus className="size-4" />
          Novo plano SaaS
        </Button>
      </div>

      {feedback ? (
        <div
          className={`rounded-lg border px-3.5 py-2.5 text-sm ${
            feedback.tipo === "ok"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.texto}
        </div>
      ) : null}

      {/* Gerador rápido de link Stripe Checkout para qualquer tenant */}
      <div className="rounded-xl border border-border bg-card p-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
          <Link2 className="size-4 text-primary" />
          Gerar link de Checkout Stripe para um tenant
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-xs text-muted-foreground">Empresa</label>
            <select
              value={tenantCheckout}
              onChange={(e) => setTenantCheckout(e.target.value)}
              className="h-control-form w-full rounded-lg border border-border bg-background px-3 text-sm"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.slug}>
                  {t.nome} ({t.slug})
                </option>
              ))}
            </select>
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="mb-1 block text-xs text-muted-foreground">Plano Stripe</label>
            <select
              value={planoCheckout}
              onChange={(e) => setPlanoCheckout(e.target.value)}
              className="h-control-form w-full rounded-lg border border-border bg-background px-3 text-sm"
            >
              {planos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome} — {formatarMoedaBRL(p.preco_mensal)}{" "}
                  {p.stripe_price_id ? `(${p.stripe_price_id})` : "(sem price_id)"}
                </option>
              ))}
            </select>
          </div>
          <Button type="button" disabled={pendente} onClick={gerarCheckout}>
            {pendente ? "Gerando..." : "Gerar link de Checkout"}
          </Button>
        </div>
        {checkoutUrlGerado ? (
          <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 p-2.5 text-xs">
            <span className="truncate font-mono">{checkoutUrlGerado}</span>
            <Button
              type="button"
              variante="contorno"
              tamanho="pequeno"
              onClick={() => void navigator.clipboard.writeText(checkoutUrlGerado)}
            >
              <Copy className="size-3.5" />
              Copiar
            </Button>
            <a
              href={checkoutUrlGerado}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              Abrir <ExternalLink className="size-3.5" />
            </a>
          </div>
        ) : null}
      </div>

      {/* Navegação por abas */}
      <div className="flex gap-1 border-b border-border">
        {[
          { id: "faturas", rotulo: `Faturas (${faturas.length})` },
          { id: "planos", rotulo: `Planos SaaS (${planos.length})` },
          { id: "webhooks", rotulo: `Webhooks Stripe (${webhooks.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setAba(item.id as "faturas" | "planos" | "webhooks")}
            className={`border-b-2 px-4 py-2 text-sm font-medium transition-colors ${
              aba === item.id
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            {item.rotulo}
          </button>
        ))}
      </div>

      {aba === "faturas" ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <select
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value)}
              className="h-control-form rounded-lg border border-border bg-card px-3 text-sm"
            >
              <option value="">Todos os status</option>
              <option value="PAID">Paga (PAID)</option>
              <option value="OPEN">Em aberto (OPEN)</option>
              <option value="UNCOLLECTIBLE">Incobrável (UNCOLLECTIBLE)</option>
              <option value="DRAFT">Rascunho (DRAFT)</option>
              <option value="VOID">Anulada (VOID)</option>
            </select>
          </div>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Empresa</th>
                  <th className="px-4 py-3">Invoice ID</th>
                  <th className="px-4 py-3">Valor</th>
                  <th className="px-4 py-3">Vencimento</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {faturasFiltradas.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3 font-medium">{f.empresa_nome}</td>
                    <td className="px-4 py-3 font-mono text-xs">{f.stripe_invoice_id}</td>
                    <td className="px-4 py-3 font-medium">{formatarMoedaBRL(f.valor)}</td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">
                      {formatarDataHoraBR(f.vencimento)}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tom={tomFatura(f.status)}>{f.status}</Badge>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        {f.hosted_invoice_url ? (
                          <a
                            href={f.hosted_invoice_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            Fatura <ExternalLink className="size-3" />
                          </a>
                        ) : null}
                        {f.invoice_pdf ? (
                          <a
                            href={f.invoice_pdf}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                          >
                            <FileText className="size-3" /> PDF
                          </a>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
                {faturasFiltradas.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      Nenhuma fatura registrada ainda.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {aba === "planos" ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Plano</th>
                <th className="px-4 py-3">Valor mensal</th>
                <th className="px-4 py-3">Limite usuários</th>
                <th className="px-4 py-3">Stripe Price ID</th>
                <th className="px-4 py-3">Carência</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {planos.map((p) => (
                <tr key={p.id}>
                  <td className="px-4 py-3 font-medium">{p.nome}</td>
                  <td className="px-4 py-3">{formatarMoedaBRL(p.preco_mensal)}</td>
                  <td className="px-4 py-3">{p.max_usuarios}</td>
                  <td className="px-4 py-3 font-mono text-xs">{p.stripe_price_id || "—"}</td>
                  <td className="px-4 py-3">{p.dias_carencia_padrao ?? 0}d</td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      type="button"
                      variante="contorno"
                      tamanho="pequeno"
                      onClick={() => abrirPlanoModal(p)}
                    >
                      Editar
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {aba === "webhooks" ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Evento</th>
                <th className="px-4 py-3">Event ID</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Processado em</th>
                <th className="px-4 py-3">Detalhes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {webhooks.map((w) => (
                <tr key={w.id}>
                  <td className="px-4 py-3 font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <Webhook className="size-3.5 text-muted-foreground" />
                      {w.event_type}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{w.event_id}</td>
                  <td className="px-4 py-3">
                    <Badge tom={tomWebhook(w.status)}>{w.status}</Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">
                    {formatarDataHoraBR(w.processed_at)}
                  </td>
                  <td className="px-4 py-3 text-xs text-destructive">{w.error_message || "—"}</td>
                </tr>
              ))}
              {webhooks.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                    Nenhum webhook Stripe recebido ainda.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      ) : null}

      {modalPlano ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {editandoPlano ? `Editar plano ${editandoPlano.nome}` : "Novo plano SaaS"}
              </h2>
              <button
                type="button"
                onClick={() => setModalPlano(false)}
                className="rounded p-1 hover:bg-muted"
              >
                <X className="size-4" />
              </button>
            </div>
            <form onSubmit={salvarPlano} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Nome</label>
                  <Input required value={pNome} onChange={(e) => setPNome(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Valor mensal (R$)</label>
                  <Input required value={pPreco} onChange={(e) => setPPreco(e.target.value)} />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Limite de usuários</label>
                  <Input
                    required
                    type="number"
                    min={1}
                    value={pMaxUsers}
                    onChange={(e) => setPMaxUsers(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Carência padrão (dias)</label>
                  <Input
                    type="number"
                    min={0}
                    max={90}
                    value={pCarencia}
                    onChange={(e) => setPCarencia(e.target.value)}
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Stripe Product ID</label>
                  <Input
                    value={pProductId}
                    onChange={(e) => setPProductId(e.target.value)}
                    placeholder="prod_..."
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Stripe Price ID</label>
                  <Input
                    value={pPriceId}
                    onChange={(e) => setPPriceId(e.target.value)}
                    placeholder="price_..."
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Features (JSON)</label>
                <textarea
                  rows={4}
                  value={pFeatures}
                  onChange={(e) => setPFeatures(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background p-2.5 font-mono text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variante="contorno" onClick={() => setModalPlano(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={pendente}>
                  {pendente ? "Salvando..." : "Salvar plano"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
