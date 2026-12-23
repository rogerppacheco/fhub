"use client";

import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  ExternalLink,
  FileText,
  Sparkles,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { Badge, type TomDoSelo } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { abrirPortalBilling, iniciarCheckoutPlano } from "@/lib/acoes-billing";
import type { MeuPlanoPayload } from "@/lib/billing-modelos";
import { CASCA_OPERACAO } from "@/lib/classes-operacao";
import { formatarDataBr } from "@/lib/datas";
import { nomeDoStatus } from "@/lib/modelos";
import { formatarDataHoraBR, formatarMoedaBRL } from "@/lib/platform-modelos";
import { cn } from "@/lib/utils";

function tomStatus(status: string): TomDoSelo {
  const s = status.toUpperCase();
  if (s === "ACTIVE" || s === "PAID") return "positivo";
  if (s === "TRIAL") return "marca";
  if (s === "PAST_DUE" || s === "OPEN") return "alerta";
  return "negativo";
}

function formatarRenovacao(
  currentPeriodEnd: string | null | undefined,
  dataVencimento: string | null | undefined,
): string {
  if (currentPeriodEnd) return formatarDataHoraBR(currentPeriodEnd);
  return formatarDataBr(dataVencimento);
}

export function PainelMeuPlano({
  dados,
  checkoutResultado,
  abaInicial = "assinatura",
}: {
  dados: MeuPlanoPayload;
  checkoutResultado?: string;
  abaInicial?: "assinatura" | "faturas";
}) {
  const router = useRouter();
  const [aba, setAba] = useState<"assinatura" | "faturas">(abaInicial);
  const [pendente, iniciarTransicao] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  const { empresa, assinatura, planos_disponiveis: planos, faturas, pode_gerenciar_pagamento } =
    dados;

  function trocarAba(proxima: "assinatura" | "faturas") {
    setAba(proxima);
    const params = new URLSearchParams();
    if (proxima === "faturas") params.set("aba", "faturas");
    if (checkoutResultado) params.set("checkout", checkoutResultado);
    const qs = params.toString();
    router.replace(`/t/${empresa.slug}/meu-plano${qs ? `?${qs}` : ""}`, { scroll: false });
  }

  function abrirCheckout(planoId: number) {
    setErro(null);
    iniciarTransicao(async () => {
      const res = await iniciarCheckoutPlano(empresa.slug, planoId);
      if (res.erro) {
        setErro(res.erro);
        toast.error(res.erro);
        return;
      }
      if (res.url) {
        window.location.href = res.url;
      }
    });
  }

  function abrirPortal() {
    setErro(null);
    iniciarTransicao(async () => {
      const res = await abrirPortalBilling(empresa.slug);
      if (res.erro) {
        setErro(res.erro);
        toast.error(res.erro);
        return;
      }
      if (res.url) {
        window.location.href = res.url;
      }
    });
  }

  return (
    <div className={CASCA_OPERACAO}>
      {/* Header em 1 linha com abas Assinatura | Faturas */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-lg font-semibold tracking-tight">Meu Plano</h1>
          <nav aria-label="Seções do plano" className="flex items-center gap-1">
            {[
              { id: "assinatura" as const, rotulo: "Assinatura" },
              { id: "faturas" as const, rotulo: `Faturas (${faturas.length})` },
            ].map((item) => {
              const ativa = aba === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => trocarAba(item.id)}
                  className={cn(
                    "border-b-2 px-2.5 py-1 text-sm font-medium transition-colors",
                    ativa
                      ? "border-primary text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {item.rotulo}
                </button>
              );
            })}
          </nav>
        </div>

        {pode_gerenciar_pagamento ? (
          <Button
            type="button"
            variante="contorno"
            tamanho="pequeno"
            disabled={pendente}
            onClick={abrirPortal}
          >
            <CreditCard className="size-3.5" />
            Portal de Pagamento
          </Button>
        ) : null}
      </div>

      {checkoutResultado === "success" ? (
        <div className="flex shrink-0 items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-100">
          <CheckCircle2 className="size-4 shrink-0" />
          <span>
            Pagamento confirmado! Assim que a Stripe enviar a confirmação, sua assinatura será
            atualizada automaticamente.
          </span>
        </div>
      ) : null}

      {checkoutResultado === "canceled" ? (
        <div className="flex shrink-0 items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100">
          <AlertTriangle className="size-4 shrink-0" />
          <span>O checkout foi cancelado. Você pode escolher um plano novamente abaixo.</span>
        </div>
      ) : null}

      {assinatura.bloqueada ? (
        <div className="flex shrink-0 items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Acesso operacional suspenso por pendência na assinatura</p>
            <p className="mt-0.5 text-xs">
              Regularize escolhendo um plano abaixo ou atualizando o meio de pagamento no Portal
              Stripe para liberar o acesso da equipe imediatamente.
            </p>
          </div>
        </div>
      ) : assinatura.dentro_da_carencia ? (
        <div className="flex shrink-0 items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <div>
            <p className="font-semibold">Fatura em atraso — período de carência ativo</p>
            <p className="mt-0.5 text-xs">
              Sua empresa possui {assinatura.dias_carencia} dia(s) de carência antes do bloqueio
              automático. Atualize o pagamento pelo Portal Stripe.
            </p>
          </div>
        </div>
      ) : null}

      {erro ? (
        <div className="shrink-0 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2 text-sm text-destructive">
          {erro}
        </div>
      ) : null}

      {aba === "assinatura" ? (
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-0.5">
          {/* Card compacto do plano atual */}
          <div className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-3">
            <div>
              <p className="text-[11px] font-medium uppercase text-muted-foreground">Plano atual</p>
              <p className="mt-0.5 text-lg font-semibold">{assinatura.plano.nome}</p>
              <p className="text-xs text-muted-foreground tabular-nums">
                {formatarMoedaBRL(assinatura.plano.preco_mensal)} / mês
                {assinatura.plano.cobra_por_uso ? " + consumo variável" : ""}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase text-muted-foreground">Situação</p>
              <div className="mt-1">
                <Badge tom={tomStatus(assinatura.status)}>{nomeDoStatus(assinatura.status)}</Badge>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Limite de {assinatura.plano.max_usuarios} usuários · {empresa.nome}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium uppercase text-muted-foreground">
                Renovação / Vencimento
              </p>
              <p className="mt-1 text-sm font-medium tabular-nums">
                {formatarRenovacao(assinatura.current_period_end, assinatura.data_vencimento)}
              </p>
            </div>
          </div>

          {/* Consumo Parcial do Ciclo Atual (planos híbridos) */}
          {dados.consumo_parcial && dados.consumo_parcial.cobra_por_uso ? (
            <section className="space-y-3 rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold">Consumo Parcial do Ciclo Atual</h2>
                  <p className="text-xs text-muted-foreground">
                    Apuração automática em tempo real anexada no fechamento da próxima fatura
                    mensal.
                  </p>
                </div>
                <Badge tom="marca">
                  Modo {dados.consumo_parcial.modo_faixa_pedido === "VOLUME" ? "Volume" : "Graduado"}
                </Badge>
              </div>

              {!dados.consumo_parcial.marco_corte_definido ? (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-950 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-100">
                  A medição variável inicia automaticamente assim que a assinatura estiver ativa.
                </div>
              ) : null}

              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-border bg-background p-3">
                  <p className="text-xs text-muted-foreground">Mensalidade fixa</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums">
                    {formatarMoedaBRL(dados.consumo_parcial.mensalidade_fixa)}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-background p-3">
                  <p className="text-xs text-muted-foreground">Pedidos PAP no ciclo</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums">
                    {formatarMoedaBRL(dados.consumo_parcial.pedidos_pap.subtotal)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {dados.consumo_parcial.pedidos_pap.quantidade} pedido(s)
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-background p-3">
                  <p className="text-xs text-muted-foreground">Vendas instaladas (GROSS)</p>
                  <p className="mt-0.5 text-base font-semibold tabular-nums">
                    {formatarMoedaBRL(dados.consumo_parcial.vendas_instaladas.subtotal)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    {dados.consumo_parcial.vendas_instaladas.quantidade} un ×{" "}
                    {formatarMoedaBRL(dados.consumo_parcial.vendas_instaladas.valor_unitario)}
                  </p>
                </div>
                <div className="rounded-lg border border-primary/40 bg-primary/5 p-3">
                  <p className="text-xs font-medium text-primary">Total estimado</p>
                  <p className="mt-0.5 text-base font-bold tabular-nums">
                    {formatarMoedaBRL(dados.consumo_parcial.total_estimado)}
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Desde {formatarDataHoraBR(dados.consumo_parcial.inicio_cobranca_variavel)}
                  </p>
                </div>
              </div>

              {dados.consumo_parcial.pedidos_pap.faixas.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-border">
                  <table className="w-full text-left text-xs">
                    <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 uppercase text-muted-foreground backdrop-blur">
                      <tr>
                        <th className="px-3 py-2">Faixa de Pedidos PAP</th>
                        <th className="px-3 py-2">Qtd</th>
                        <th className="px-3 py-2">Unitário</th>
                        <th className="px-3 py-2 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {dados.consumo_parcial.pedidos_pap.faixas.map((fx, i) => (
                        <tr key={i}>
                          <td className="px-3 py-2">
                            {fx.ate === null
                              ? `${fx.de}+ pedidos`
                              : `${fx.de} a ${fx.ate} pedidos`}
                          </td>
                          <td className="px-3 py-2 tabular-nums">{fx.quantidade}</td>
                          <td className="px-3 py-2 tabular-nums">
                            {formatarMoedaBRL(fx.valor_unitario)}
                          </td>
                          <td className="px-3 py-2 text-right font-medium tabular-nums">
                            {formatarMoedaBRL(fx.subtotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Planos disponíveis */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5">
              <Sparkles className="size-4 text-primary" />
              <h2 className="text-sm font-semibold">Assinar / Trocar Plano</h2>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              {planos.map((plano) => {
                const atual = plano.id === assinatura.plano.id && !assinatura.bloqueada;
                const featuresList = Object.entries(plano.features || {}).filter(([, v]) =>
                  Boolean(v),
                );
                return (
                  <div
                    key={plano.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 ${
                      atual ? "border-primary bg-primary/5" : "border-border bg-card"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-semibold">{plano.nome}</h3>
                        {atual ? <Badge tom="marca">Atual</Badge> : null}
                      </div>
                      <p className="mt-1.5 text-xl font-bold tabular-nums">
                        {formatarMoedaBRL(plano.preco_mensal)}
                        <span className="text-xs font-normal text-muted-foreground"> /mês</span>
                      </p>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        Até {plano.max_usuarios} usuários ativos
                      </p>
                      {featuresList.length > 0 ? (
                        <ul className="mt-2.5 space-y-1 text-xs text-muted-foreground">
                          {featuresList.map(([k]) => (
                            <li key={k} className="flex items-center gap-1.5">
                              <CheckCircle2 className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                              {k}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>

                    <div className="mt-4">
                      {pode_gerenciar_pagamento ? (
                        <Button
                          type="button"
                          variante={atual ? "contorno" : "primario"}
                          className="w-full"
                          disabled={pendente || !plano.stripe_price_id}
                          onClick={() => abrirCheckout(plano.id)}
                        >
                          {!plano.stripe_price_id
                            ? "Indisponível online"
                            : atual
                              ? "Plano ativo"
                              : "Assinar / Trocar Plano"}
                        </Button>
                      ) : (
                        <p className="text-center text-xs text-muted-foreground">
                          Apenas gestores podem contratar ou alterar o plano.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {faturas.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Nenhuma fatura emitida até o momento.
            </div>
          ) : (
            <>
              {/* Cards mobile (< md) */}
              <ul className="min-h-0 flex-1 space-y-2 overflow-y-auto md:hidden">
                {faturas.map((f) => (
                  <li key={f.id} className="rounded-xl border border-border bg-card p-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <span className="truncate font-mono font-medium">{f.stripe_invoice_id}</span>
                      <Badge tom={tomStatus(f.status)}>{f.status}</Badge>
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2 text-muted-foreground">
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        {formatarMoedaBRL(f.valor)}
                      </span>
                      <span className="tabular-nums">{formatarDataHoraBR(f.vencimento)}</span>
                    </div>
                    {f.hosted_invoice_url || f.invoice_pdf ? (
                      <div className="mt-2 flex flex-wrap gap-3 border-t border-border pt-2">
                        {f.hosted_invoice_url ? (
                          <a
                            href={f.hosted_invoice_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            Visualizar <ExternalLink className="size-3" />
                          </a>
                        ) : null}
                        {f.invoice_pdf ? (
                          <a
                            href={f.invoice_pdf}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <FileText className="size-3.5" /> Baixar PDF
                          </a>
                        ) : null}
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>

              {/* Tabela desktop (>= md) com sticky thead */}
              <div className="hidden min-h-0 flex-1 overflow-auto rounded-lg border border-border bg-card md:block">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 text-xs uppercase text-muted-foreground backdrop-blur">
                    <tr>
                      <th className="px-3.5 py-2.5">Fatura</th>
                      <th className="px-3.5 py-2.5">Vencimento</th>
                      <th className="px-3.5 py-2.5">Valor</th>
                      <th className="px-3.5 py-2.5">Status</th>
                      <th className="px-3.5 py-2.5 text-right">Comprovante</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {faturas.map((f) => (
                      <tr key={f.id} className="hover:bg-muted/30">
                        <td className="px-3.5 py-2.5 font-mono text-xs">{f.stripe_invoice_id}</td>
                        <td className="px-3.5 py-2.5 text-xs text-muted-foreground tabular-nums">
                          {formatarDataHoraBR(f.vencimento)}
                        </td>
                        <td className="px-3.5 py-2.5 font-medium tabular-nums">
                          {formatarMoedaBRL(f.valor)}
                        </td>
                        <td className="px-3.5 py-2.5">
                          <Badge tom={tomStatus(f.status)}>{f.status}</Badge>
                        </td>
                        <td className="px-3.5 py-2.5 text-right">
                          <div className="flex justify-end gap-3">
                            {f.hosted_invoice_url ? (
                              <a
                                href={f.hosted_invoice_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                              >
                                Visualizar <ExternalLink className="size-3" />
                              </a>
                            ) : null}
                            {f.invoice_pdf ? (
                              <a
                                href={f.invoice_pdf}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                              >
                                <FileText className="size-3.5" /> Baixar PDF
                              </a>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
