"use client";

import {
  Activity,
  AlertTriangle,
  CalendarClock,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Info,
  Link2,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Webhook,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { Badge, type TomDoSelo } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  atualizarTenantPlataforma,
  gerarLinkCheckoutTenant,
  salvarPlanoPlataforma,
  sincronizarPlanoStripe,
} from "@/lib/acoes-platform";
import type { FaixaPedidoPap } from "@/lib/billing-modelos";
import {
  FAIXAS_PADRAO_SIMULADOR,
  formatarDataHoraBR,
  formatarMoedaBRL,
  type PlatformInvoice,
  type PlatformPlan,
  type PlatformStripeStatus,
  type PlatformTenant,
  type PlatformUsagePreview,
  type PlatformWebhookLog,
} from "@/lib/platform-modelos";

type FaixaEditavel = {
  ate: string;
  valor_unitario: string;
};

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

function badgeStripeStatus(status: PlatformStripeStatus): { tom: TomDoSelo; rotulo: string } {
  if (!status.configured || status.mode === "unconfigured") {
    return { tom: "negativo", rotulo: "Stripe: Não configurado" };
  }
  if (status.mode === "test") {
    return { tom: "alerta", rotulo: "Stripe: Conectado — Modo Teste" };
  }
  return { tom: "positivo", rotulo: "Stripe: Conectado — Produção" };
}

function faixasParaEditavel(faixas?: FaixaPedidoPap[]): FaixaEditavel[] {
  if (!faixas || faixas.length === 0) {
    return FAIXAS_PADRAO_SIMULADOR.map((f) => ({
      ate: f.ate === null ? "" : String(f.ate),
      valor_unitario: f.valor_unitario,
    }));
  }
  return faixas.map((f, idx) => ({
    ate: idx === faixas.length - 1 || f.ate === null ? "" : String(f.ate),
    valor_unitario: String(f.valor_unitario),
  }));
}

function isoParaDatetimeLocalSP(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const partes = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const mapa = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return `${mapa.year}-${mapa.month}-${mapa.day}T${mapa.hour}:${mapa.minute}`;
}

function primeiroDiaDoMesAtualLocal(): string {
  const agora = new Date();
  const partes = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(agora);
  const mapa = Object.fromEntries(partes.map((p) => [p.type, p.value]));
  return `${mapa.year}-${mapa.month}-01T00:00`;
}

function formatarDataFlexivelBR(valor: string | null | undefined): string {
  if (!valor) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [ano, mes, dia] = valor.split("-");
    return `${dia}/${mes}/${ano}`;
  }
  return formatarDataHoraBR(valor);
}

export function PainelBillingPlataforma({
  faturas,
  webhooks,
  tenants,
  planos,
  stripeStatus,
}: {
  faturas: PlatformInvoice[];
  webhooks: PlatformWebhookLog[];
  tenants: PlatformTenant[];
  planos: PlatformPlan[];
  stripeStatus: PlatformStripeStatus;
}) {
  const router = useRouter();
  const [aba, setAba] = useState<"faturas" | "planos" | "consumo" | "webhooks">("faturas");
  const [filtroStatus, setFiltroStatus] = useState("");
  const [pendente, iniciarTransicao] = useTransition();
  const [feedback, setFeedback] = useState<{
    tipo: "ok" | "alerta" | "erro";
    texto: string;
  } | null>(null);
  const [copiadoUrl, setCopiadoUrl] = useState<string | null>(null);

  // Modal Gerar Link de Checkout para um Tenant
  const [modalCheckout, setModalCheckout] = useState(false);
  const [tenantCheckout, setTenantCheckout] = useState(tenants[0]?.slug || "");
  const [planoCheckout, setPlanoCheckout] = useState(planos[0] ? String(planos[0].id) : "");
  const [checkoutUrlGerado, setCheckoutUrlGerado] = useState<string | null>(null);

  // Aba Consumo Variável (Prévia por Tenant — BFF GET com AbortController + reqIdRef)
  const [tenantPrevia, setTenantPrevia] = useState(tenants[0]?.slug || "");
  const [usagePreview, setUsagePreview] = useState<PlatformUsagePreview | null>(null);
  const [carregandoPrevia, setCarregandoPrevia] = useState(false);
  const [salvandoCorte, setSalvandoCorte] = useState(false);
  const [corteInput, setCorteInput] = useState("");
  const [erroPrevia, setErroPrevia] = useState<string | null>(null);
  const [feedbackPrevia, setFeedbackPrevia] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const abortPreviaRef = useRef<AbortController | null>(null);
  const reqIdPreviaRef = useRef(0);

  // Modal Plano SaaS (fixo ou híbrido com sincronização automática na Stripe)
  const [modalPlano, setModalPlano] = useState(false);
  const [editandoPlano, setEditandoPlano] = useState<PlatformPlan | null>(null);
  const [pNome, setPNome] = useState("");
  const [pPreco, setPPreco] = useState("299.90");
  const [pMaxUsers, setPMaxUsers] = useState("20");
  const [pCarencia, setPCarencia] = useState("5");
  const [pFeatures, setPFeatures] = useState("{}");
  const [pCobraPorUso, setPCobraPorUso] = useState(false);
  const [pValorSetup, setPValorSetup] = useState("0.00");
  const [pValorInstalada, setPValorInstalada] = useState("0.00");
  const [pModoFaixa, setPModoFaixa] = useState<"GRADUADO" | "VOLUME">("GRADUADO");
  const [pFaixas, setPFaixas] = useState<FaixaEditavel[]>(() => faixasParaEditavel());

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortPreviaRef.current?.abort();
      abortPreviaRef.current = null;
      reqIdPreviaRef.current += 1;
    };
  }, []);

  if (tenants.length > 0 && !tenants.some((t) => t.slug === tenantCheckout)) {
    setTenantCheckout(tenants[0].slug);
  }
  if (tenants.length > 0 && !tenants.some((t) => t.slug === tenantPrevia)) {
    setTenantPrevia(tenants[0].slug);
  }
  if (planos.length > 0 && !planos.some((p) => String(p.id) === planoCheckout)) {
    setPlanoCheckout(String(planos[0].id));
  }

  const faturasFiltradas = useMemo(
    () => (filtroStatus ? faturas.filter((f) => f.status === filtroStatus) : faturas),
    [faturas, filtroStatus],
  );

  const infoStatus = badgeStripeStatus(stripeStatus);
  const bloqueadoPrevia = carregandoPrevia || salvandoCorte || pendente;

  const cancelarPreviaEmVoo = useCallback(() => {
    reqIdPreviaRef.current += 1;
    abortPreviaRef.current?.abort();
    abortPreviaRef.current = null;
    if (mountedRef.current) {
      setCarregandoPrevia(false);
    }
  }, []);

  const consultarPrevia = useCallback(
    async (slugAlvo?: string, opcoes?: { preservarFeedback?: boolean }): Promise<boolean> => {
      const slug = slugAlvo || tenantPrevia;
      if (!slug) return false;

      abortPreviaRef.current?.abort();
      const controller = new AbortController();
      abortPreviaRef.current = controller;
      const reqId = ++reqIdPreviaRef.current;

      setErroPrevia(null);
      if (!opcoes?.preservarFeedback) {
        setFeedbackPrevia(null);
      }
      setCarregandoPrevia(true);

      try {
        const resposta = await fetch(
          `/platform/billing/previa-consumo?slug=${encodeURIComponent(slug)}`,
          {
            method: "GET",
            cache: "no-store",
            signal: controller.signal,
            headers: { Accept: "application/json" },
          },
        );

        if (!mountedRef.current || reqId !== reqIdPreviaRef.current) {
          return false;
        }

        if (resposta.status === 401) {
          window.location.href = "/sair";
          return false;
        }

        const dados = (await resposta.json().catch(() => null)) as
          | (PlatformUsagePreview & { detail?: string; erro?: string })
          | null;

        if (!mountedRef.current || reqId !== reqIdPreviaRef.current) {
          return false;
        }

        if (!resposta.ok || !dados || !dados.previa) {
          setErroPrevia(
            dados?.detail || dados?.erro || "Não foi possível carregar a prévia de consumo.",
          );
          setUsagePreview(null);
          return false;
        }

        setUsagePreview(dados);
        setCorteInput(isoParaDatetimeLocalSP(dados.assinatura.inicio_cobranca_variavel));
        return true;
      } catch (erro) {
        if (
          (erro instanceof Error && erro.name === "AbortError") ||
          !mountedRef.current ||
          reqId !== reqIdPreviaRef.current
        ) {
          return false;
        }
        setErroPrevia("Falha inesperada ao consultar a prévia de consumo.");
        setUsagePreview(null);
        return false;
      } finally {
        if (mountedRef.current && reqId === reqIdPreviaRef.current) {
          abortPreviaRef.current = null;
          setCarregandoPrevia(false);
        }
      }
    },
    [tenantPrevia],
  );

  function copiarTexto(texto: string) {
    void navigator.clipboard.writeText(texto);
    setCopiadoUrl(texto);
    toast.success("Link copiado para a área de transferência.");
    setTimeout(() => setCopiadoUrl((atual) => (atual === texto ? null : atual)), 2000);
  }

  function abrirPlanoModal(plano: PlatformPlan | null) {
    setEditandoPlano(plano);
    setPNome(plano?.nome || "");
    setPPreco(plano?.preco_mensal || "299.90");
    setPMaxUsers(String(plano?.max_usuarios ?? 20));
    setPCarencia(String(plano?.dias_carencia_padrao ?? 5));
    setPFeatures(JSON.stringify(plano?.features ?? {}, null, 2));
    setPCobraPorUso(Boolean(plano?.cobra_por_uso));
    setPValorSetup(plano?.valor_setup ?? "0.00");
    setPValorInstalada(plano?.valor_venda_instalada ?? "0.00");
    setPModoFaixa(plano?.modo_faixa_pedido === "VOLUME" ? "VOLUME" : "GRADUADO");
    setPFaixas(faixasParaEditavel(plano?.faixas_pedido_pap));
    setModalPlano(true);
  }

  function preencherTabelaPadraoSimulador() {
    setPCobraPorUso(true);
    setPPreco("199.00");
    setPValorSetup("1197.00");
    setPValorInstalada("6.00");
    setPModoFaixa("GRADUADO");
    setPFaixas(
      FAIXAS_PADRAO_SIMULADOR.map((f) => ({
        ate: f.ate === null ? "" : String(f.ate),
        valor_unitario: f.valor_unitario,
      })),
    );
  }

  function adicionarFaixa() {
    setPFaixas((atual) => {
      if (atual.length === 0) {
        return [{ ate: "", valor_unitario: "0.20" }];
      }
      const ultima = atual[atual.length - 1];
      const anteriores = atual.slice(0, -1);
      const ultimoLimite =
        anteriores.length > 0 ? Number(anteriores[anteriores.length - 1].ate || 0) : 0;
      const novoLimite = ultimoLimite > 0 ? ultimoLimite + 100 : 99;
      return [
        ...anteriores,
        { ate: String(novoLimite), valor_unitario: ultima.valor_unitario || "0.50" },
        { ate: "", valor_unitario: ultima.valor_unitario || "0.20" },
      ];
    });
  }

  function removerFaixa(idx: number) {
    setPFaixas((atual) => {
      if (atual.length <= 1 || idx === atual.length - 1) return atual;
      return atual.filter((_, i) => i !== idx);
    });
  }

  function atualizarFaixa(idx: number, campo: "ate" | "valor_unitario", valor: string) {
    setPFaixas((atual) =>
      atual.map((item, i) => (i === idx ? { ...item, [campo]: valor } : item)),
    );
  }

  function fecharModalPlano() {
    setModalPlano(false);
    setFeedback((atual) => (atual?.tipo === "erro" ? null : atual));
  }

  function trocarAba(novaAba: "faturas" | "planos" | "consumo" | "webhooks") {
    if (salvandoCorte) return;
    setFeedback(null);
    setCheckoutUrlGerado(null);
    setErroPrevia(null);
    setFeedbackPrevia(null);
    if (novaAba !== "consumo") {
      cancelarPreviaEmVoo();
    }
    setAba(novaAba);
    if (novaAba === "consumo" && tenantPrevia) {
      void consultarPrevia(tenantPrevia);
    }
  }

  function salvarPlano(e: React.FormEvent) {
    e.preventDefault();
    if (pendente) return;
    let featuresObj: Record<string, unknown> = {};
    try {
      featuresObj = JSON.parse(pFeatures || "{}");
    } catch {
      setFeedback({ tipo: "erro", texto: "JSON de features inválido." });
      return;
    }

    let faixasPayload: FaixaPedidoPap[] = [];
    if (pCobraPorUso) {
      if (pFaixas.length === 0) {
        setFeedback({ tipo: "erro", texto: "Adicione ao menos uma faixa aberta de pedidos." });
        return;
      }
      faixasPayload = pFaixas.map((f, idx) => {
        const ehUltima = idx === pFaixas.length - 1;
        return {
          ate: ehUltima ? null : Number(f.ate),
          valor_unitario: f.valor_unitario.replace(",", ".").trim(),
        };
      });
    }

    iniciarTransicao(async () => {
      const res = await salvarPlanoPlataforma(editandoPlano?.id ?? null, {
        nome: pNome,
        preco_mensal: pPreco.replace(",", "."),
        max_usuarios: Number(pMaxUsers),
        dias_carencia_padrao: Number(pCarencia) || 0,
        features: featuresObj,
        cobra_por_uso: pCobraPorUso,
        valor_setup: (pCobraPorUso ? pValorSetup : "0.00").replace(",", "."),
        valor_venda_instalada: (pCobraPorUso ? pValorInstalada : "0.00").replace(",", "."),
        modo_faixa_pedido: pModoFaixa,
        faixas_pedido_pap: faixasPayload,
      });
      if (!mountedRef.current) return;
      if (res.erro) {
        setFeedback({ tipo: "erro", texto: res.erro });
        toast.error(res.erro);
        return;
      }
      setModalPlano(false);
      if (res.aviso) {
        setFeedback({ tipo: "alerta", texto: res.aviso });
        toast.warning(res.aviso);
      } else {
        const msg = res.mensagem || "Plano salvo e sincronizado com a Stripe.";
        setFeedback({ tipo: "ok", texto: msg });
        toast.success(msg);
      }
      router.refresh();
      // Invalida prévia em memória e recarrega automaticamente via BFF se a aba de consumo estiver ativa
      if (aba === "consumo" && tenantPrevia) {
        void consultarPrevia(tenantPrevia);
      } else {
        setUsagePreview(null);
      }
    });
  }

  function sincronizarPlano(plano: PlatformPlan) {
    if (pendente) return;
    setFeedback(null);
    iniciarTransicao(async () => {
      const res = await sincronizarPlanoStripe(plano.id);
      if (!mountedRef.current) return;
      if (res.erro) {
        setFeedback({ tipo: "erro", texto: res.erro });
        toast.error(res.erro);
        return;
      }
      const msg = `Plano "${plano.nome}" sincronizado com a Stripe.`;
      setFeedback({ tipo: "ok", texto: msg });
      toast.success(msg);
      router.refresh();
    });
  }

  function gerarCheckout() {
    if (!tenantCheckout || pendente) return;
    setFeedback(null);
    setCheckoutUrlGerado(null);
    iniciarTransicao(async () => {
      const res = await gerarLinkCheckoutTenant(
        tenantCheckout,
        planoCheckout ? Number(planoCheckout) : undefined,
      );
      if (!mountedRef.current) return;
      if (res.erro) {
        setFeedback({ tipo: "erro", texto: res.erro });
        toast.error(res.erro);
        return;
      }
      setCheckoutUrlGerado(res.checkoutUrl || null);
      const msg = "Link de Checkout Stripe gerado com sucesso.";
      setFeedback({ tipo: "ok", texto: msg });
      toast.success(msg);
      router.refresh();
    });
  }

  async function salvarCorteERecalcular(novoValor?: string) {
    if (!tenantPrevia || salvandoCorte) return;
    const slugAlvo = tenantPrevia;
    const valorFinal = novoValor !== undefined ? novoValor : corteInput;
    cancelarPreviaEmVoo();
    setErroPrevia(null);
    setFeedbackPrevia(null);
    setSalvandoCorte(true);

    try {
      const res = await atualizarTenantPlataforma(slugAlvo, {
        inicio_cobranca_variavel: valorFinal || null,
      });
      if (!mountedRef.current) return;
      if (res.erro) {
        setErroPrevia(res.erro);
        return;
      }
      const okPrevia = await consultarPrevia(slugAlvo, { preservarFeedback: true });
      if (!mountedRef.current) return;
      if (okPrevia) {
        setFeedbackPrevia("Data de corte salva e prévia recalculada com dados atualizados.");
      } else {
        setErroPrevia("Corte salvo, mas não foi possível recarregar a prévia.");
      }
      router.refresh();
    } catch {
      if (mountedRef.current) {
        setErroPrevia("Erro ao salvar a data de corte.");
      }
    } finally {
      if (mountedRef.current) {
        setSalvandoCorte(false);
      }
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-base font-semibold tracking-tight">Faturamento & Stripe</h1>
          <Badge tom={infoStatus.tom}>{infoStatus.rotulo}</Badge>
          <Badge tom={stripeStatus.webhook_configured ? "positivo" : "neutro"}>
            {stripeStatus.webhook_configured ? "Webhook ativo" : "Webhook pendente"}
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variante="contorno"
            tamanho="pequeno"
            onClick={() => {
              setCheckoutUrlGerado(null);
              setModalCheckout(true);
            }}
          >
            <Link2 className="size-3.5" />
            Gerar Checkout
          </Button>
          <Button type="button" tamanho="pequeno" onClick={() => abrirPlanoModal(null)}>
            <Plus className="size-3.5" />
            Novo plano SaaS
          </Button>
        </div>
      </div>

      {feedback ? (
        <div
          className={`flex items-start justify-between gap-2 rounded-lg border px-3.5 py-2 text-sm ${
            feedback.tipo === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-100"
              : feedback.tipo === "alerta"
                ? "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100"
                : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          <span>{feedback.texto}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
            aria-label="Fechar aviso"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {/* Navegação por abas + filtro inline */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-1">
        <div className="flex flex-wrap gap-1">
          {[
            { id: "faturas", rotulo: `Faturas (${faturas.length})` },
            { id: "planos", rotulo: `Planos SaaS (${planos.length})` },
            { id: "consumo", rotulo: "Prévia de Consumo" },
            { id: "webhooks", rotulo: `Webhooks (${webhooks.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={salvandoCorte}
              onClick={() =>
                trocarAba(item.id as "faturas" | "planos" | "consumo" | "webhooks")
              }
              className={`border-b-2 px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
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
          <select
            aria-label="Filtrar faturas por status"
            value={filtroStatus}
            onChange={(e) => setFiltroStatus(e.target.value)}
            className="h-control-compact rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
          >
            <option value="">Todos os status</option>
            <option value="PAID">Paga (PAID)</option>
            <option value="OPEN">Em aberto (OPEN)</option>
            <option value="UNCOLLECTIBLE">Incobrável (UNCOLLECTIBLE)</option>
            <option value="DRAFT">Rascunho (DRAFT)</option>
            <option value="VOID">Anulada (VOID)</option>
          </select>
        ) : null}
      </div>

      {aba === "faturas" ? (
        <>
          {/* Cards mobile (< md) */}
          <ul className="space-y-2 md:hidden">
            {faturasFiltradas.map((f) => (
              <li key={f.id} className="rounded-xl border border-border bg-card p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{f.empresa_nome}</div>
                    <div className="truncate text-muted-foreground">
                      {f.descricao || (f.assinatura ? "Assinatura mensal" : "Cobrança avulsa")}
                    </div>
                  </div>
                  <Badge tom={tomFatura(f.status)}>{f.status}</Badge>
                </div>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-muted-foreground">
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatarMoedaBRL(f.valor)}
                  </span>
                  <span className="tabular-nums">{formatarDataHoraBR(f.vencimento)}</span>
                </div>
                {f.hosted_invoice_url || f.invoice_pdf ? (
                  <div className="mt-2 flex flex-wrap gap-3 border-t border-border pt-2">
                    {f.hosted_invoice_url ? (
                      <>
                        <button
                          type="button"
                          onClick={() => copiarTexto(f.hosted_invoice_url)}
                          className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground"
                        >
                          {copiadoUrl === f.hosted_invoice_url ? (
                            <>
                              <Check className="size-3" /> Copiado
                            </>
                          ) : (
                            <>
                              <Copy className="size-3" /> Copiar
                            </>
                          )}
                        </button>
                        <a
                          href={f.hosted_invoice_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-primary hover:underline"
                        >
                          Fatura <ExternalLink className="size-3" />
                        </a>
                      </>
                    ) : null}
                    {f.invoice_pdf ? (
                      <a
                        href={f.invoice_pdf}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        <FileText className="size-3" /> PDF
                      </a>
                    ) : null}
                  </div>
                ) : null}
              </li>
            ))}
            {faturasFiltradas.length === 0 ? (
              <li className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
                Nenhuma fatura registrada ainda.
              </li>
            ) : null}
          </ul>

          {/* Tabela desktop (>= md) com sticky thead */}
          <div className="hidden max-h-[calc(100dvh-185px)] overflow-auto rounded-xl border border-border bg-card md:block">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 text-xs uppercase text-muted-foreground backdrop-blur">
                <tr>
                  <th className="px-3.5 py-2.5">Empresa / Descrição</th>
                  <th className="px-3.5 py-2.5">Invoice ID</th>
                  <th className="px-3.5 py-2.5">Valor</th>
                  <th className="px-3.5 py-2.5">Vencimento</th>
                  <th className="px-3.5 py-2.5">Status</th>
                  <th className="px-3.5 py-2.5 text-right">Links</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {faturasFiltradas.map((f) => (
                  <tr key={f.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <div className="font-medium">{f.empresa_nome}</div>
                      <div className="text-xs text-muted-foreground">
                        {f.descricao || (f.assinatura ? "Assinatura mensal" : "Cobrança avulsa")}
                      </div>
                    </td>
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
                          <>
                            <button
                              type="button"
                              onClick={() => copiarTexto(f.hosted_invoice_url)}
                              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                            >
                              {copiadoUrl === f.hosted_invoice_url ? (
                                <>
                                  <Check className="size-3" /> Copiado
                                </>
                              ) : (
                                <>
                                  <Copy className="size-3" /> Copiar
                                </>
                              )}
                            </button>
                            <a
                              href={f.hosted_invoice_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                            >
                              Fatura <ExternalLink className="size-3" />
                            </a>
                          </>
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
        </>
      ) : null}

      {aba === "planos" ? (
        <div className="max-h-[calc(100dvh-185px)] overflow-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 text-xs uppercase text-muted-foreground backdrop-blur">
              <tr>
                <th className="px-4 py-3">Plano</th>
                <th className="px-4 py-3">Modelo de preço</th>
                <th className="px-4 py-3">Limite usuários</th>
                <th className="px-4 py-3">Sincronização Stripe</th>
                <th className="px-4 py-3">Carência</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {planos.map((p) => {
                const sincronizado = Boolean(p.stripe_product_id && p.stripe_price_id);
                return (
                  <tr key={p.id}>
                    <td className="px-4 py-3">
                      <div className="font-medium">{p.nome}</div>
                      {p.cobra_por_uso ? (
                        <Badge tom="marca" className="mt-1">
                          Híbrido ({p.modo_faixa_pedido === "VOLUME" ? "Volume" : "Graduado"})
                        </Badge>
                      ) : (
                        <Badge tom="neutro" className="mt-1">
                          Fixo mensal
                        </Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium">{formatarMoedaBRL(p.preco_mensal)} /mês</div>
                      {p.cobra_por_uso ? (
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          Setup: {formatarMoedaBRL(p.valor_setup)} · GROSS:{" "}
                          {formatarMoedaBRL(p.valor_venda_instalada)}/inst. ·{" "}
                          {p.faixas_pedido_pap?.length || 0} faixas PAP
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">{p.max_usuarios}</td>
                    <td className="px-4 py-3">
                      {sincronizado ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge tom="positivo">Sincronizado</Badge>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {p.stripe_price_id}
                          </span>
                        </div>
                      ) : (
                        <Badge tom="alerta">Pendente de sincronização</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3">{p.dias_carencia_padrao ?? 0}d</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        {!sincronizado ? (
                          <Button
                            type="button"
                            variante="contorno"
                            tamanho="pequeno"
                            disabled={pendente}
                            onClick={() => sincronizarPlano(p)}
                          >
                            <RefreshCw className="size-3.5" />
                            Sincronizar agora
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variante="contorno"
                          tamanho="pequeno"
                          onClick={() => abrirPlanoModal(p)}
                        >
                          Editar
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : null}

      {aba === "consumo" ? (
        <div className="space-y-4">
          <div className="space-y-3 rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-[240px] flex-1">
                <label className="mb-1 block text-xs text-muted-foreground">
                  Selecionar empresa para simular fechamento do ciclo aberto
                </label>
                <select
                  aria-label="Selecionar empresa para prévia de consumo"
                  value={tenantPrevia}
                  disabled={bloqueadoPrevia}
                  onChange={(e) => {
                    const novoSlug = e.target.value;
                    setTenantPrevia(novoSlug);
                    void consultarPrevia(novoSlug);
                  }}
                  className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground disabled:opacity-60"
                >
                  {tenants.map((t) => (
                    <option key={t.id} value={t.slug}>
                      {t.nome} ({t.slug}) — {t.assinatura?.plano_nome || "Sem plano"}
                      {t.assinatura?.cobra_por_uso ? " [Híbrido]" : ""}
                    </option>
                  ))}
                </select>
              </div>
              <Button
                type="button"
                disabled={bloqueadoPrevia}
                onClick={() => void consultarPrevia()}
              >
                <Activity className="size-4" />
                {carregandoPrevia ? "Apurando..." : "Atualizar prévia"}
              </Button>
            </div>

            {/* Controle rápido de ajuste do marco de corte */}
            <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
              <div className="min-w-[220px] flex-1">
                <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                  <CalendarClock className="size-3.5" />
                  Início da cobrança variável (corte — fuso Brasília)
                </label>
                <Input
                  type="datetime-local"
                  disabled={bloqueadoPrevia}
                  value={corteInput}
                  onChange={(e) => setCorteInput(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variante="contorno"
                disabled={bloqueadoPrevia}
                onClick={() => {
                  const inicioMes = primeiroDiaDoMesAtualLocal();
                  setCorteInput(inicioMes);
                }}
              >
                Desde 01º do mês atual (00:00)
              </Button>
              <Button
                type="button"
                disabled={bloqueadoPrevia || !tenantPrevia}
                onClick={() => void salvarCorteERecalcular()}
              >
                <Save className="size-4" />
                {salvandoCorte ? "Salvando corte..." : "Salvar corte e recalcular"}
              </Button>
            </div>
          </div>

          {erroPrevia ? (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
              <span>{erroPrevia}</span>
              <button
                type="button"
                onClick={() => setErroPrevia(null)}
                className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
                aria-label="Fechar erro"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : null}

          {feedbackPrevia ? (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-100">
              <span>{feedbackPrevia}</span>
              <button
                type="button"
                onClick={() => setFeedbackPrevia(null)}
                className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
                aria-label="Fechar aviso"
              >
                <X className="size-4" />
              </button>
            </div>
          ) : null}

          {carregandoPrevia && !usagePreview ? (
            <div className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
                <Skeleton className="h-24 w-full rounded-xl" />
              </div>
              <Skeleton className="h-20 w-full rounded-xl" />
              <Skeleton className="h-44 w-full rounded-xl" />
            </div>
          ) : null}

          {usagePreview ? (
            <div className={`space-y-4 ${carregandoPrevia ? "opacity-60 transition-opacity" : ""}`}>
              {!usagePreview.previa.cobra_por_uso ? (
                <div className="rounded-xl border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
                  O plano atual desta empresa (<strong>{usagePreview.plano.nome}</strong>) não possui
                  cobrança variável por uso habilitada.
                </div>
              ) : !usagePreview.previa.marco_corte_definido ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" />
                  <span>
                    O marco <strong>início da cobrança variável</strong> ainda não está definido nesta
                    assinatura. Por segurança, 0 vendas são elegíveis até definir a data de corte
                    acima.
                  </span>
                </div>
              ) : null}

              {/* Diagnóstico e avisos transparentes */}
              {usagePreview.diagnostico ? (
                <div className="space-y-2 rounded-xl border border-border bg-muted/20 p-4 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-foreground">
                    <Info className="size-3.5 text-primary" />
                    Diagnóstico da base ({usagePreview.empresa.nome})
                  </div>
                  <div className="flex flex-wrap gap-x-5 gap-y-1 text-muted-foreground">
                    <span>
                      Vendas ativas: <strong>{usagePreview.diagnostico.total_vendas_ativas}</strong>
                    </span>
                    <span>
                      Com Pedido PAP ou O.S.:{" "}
                      <strong>
                        {usagePreview.diagnostico.vendas_com_identificador_pedido_total}
                      </strong>{" "}
                      (PAP: {usagePreview.diagnostico.vendas_com_pedido_pap_total} · O.S.:{" "}
                      {usagePreview.diagnostico.vendas_com_ordem_servico_total})
                    </span>
                    <span>
                      Instaladas válidas:{" "}
                      <strong>
                        {usagePreview.diagnostico.vendas_instaladas_status_valido_total}
                      </strong>
                    </span>
                    <span>
                      Antes do corte:{" "}
                      <strong>
                        {usagePreview.diagnostico.pedidos_pap_antes_do_corte} pedidos /{" "}
                        {usagePreview.diagnostico.instaladas_antes_do_corte} instaladas
                      </strong>
                    </span>
                    <span>
                      Já faturadas:{" "}
                      <strong>
                        {usagePreview.diagnostico.pedidos_pap_ja_faturados} pedidos /{" "}
                        {usagePreview.diagnostico.instaladas_ja_faturadas} instaladas
                      </strong>
                    </span>
                  </div>
                  {(usagePreview.diagnostico.pedidos_mes_antes_do_corte > 0 ||
                    usagePreview.diagnostico.instaladas_mes_antes_do_corte > 0) ? (
                    <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100">
                      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-amber-700 dark:text-amber-300" />
                      <span>
                        Existem{" "}
                        <strong>
                          {usagePreview.diagnostico.pedidos_mes_antes_do_corte} pedido(s)
                        </strong>{" "}
                        e{" "}
                        <strong>
                          {usagePreview.diagnostico.instaladas_mes_antes_do_corte} venda(s)
                          instalada(s)
                        </strong>{" "}
                        no mês atual anteriores à data de corte configurada. Use{" "}
                        <em>Desde 01º do mês atual (00:00)</em> se quiser incluí-las.
                      </span>
                    </div>
                  ) : null}
                  {usagePreview.diagnostico.vendas_mes_sem_identificador_pedido > 0 ? (
                    <div className="text-muted-foreground">
                      Nota: das {usagePreview.diagnostico.vendas_criadas_mes_atual} vendas criadas
                      no mês atual,{" "}
                      <strong>{usagePreview.diagnostico.vendas_mes_sem_identificador_pedido}</strong>{" "}
                      ainda não possuem <code>pedido_pap</code> nem <code>ordem_servico</code>{" "}
                      preenchidos e por isso não entram como Pedido PAP.
                    </div>
                  ) : null}
                </div>
              ) : null}

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Mensalidade fixa</p>
                  <p className="mt-1 text-xl font-semibold">
                    {formatarMoedaBRL(usagePreview.previa.mensalidade_fixa)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{usagePreview.plano.nome}</p>
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">
                    Pedidos PAP / O.S. ({usagePreview.previa.modo_faixa_pedido})
                  </p>
                  <p className="mt-1 text-xl font-semibold">
                    {formatarMoedaBRL(usagePreview.previa.pedidos_pap.subtotal)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {usagePreview.previa.pedidos_pap.quantidade} pedido(s) pendente(s)
                  </p>
                </div>
                <div className="rounded-xl border border-border bg-card p-4">
                  <p className="text-xs text-muted-foreground">Taxa GROSS (Instaladas)</p>
                  <p className="mt-1 text-xl font-semibold">
                    {formatarMoedaBRL(usagePreview.previa.vendas_instaladas.subtotal)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {usagePreview.previa.vendas_instaladas.quantidade} un ×{" "}
                    {formatarMoedaBRL(usagePreview.previa.vendas_instaladas.valor_unitario)}
                  </p>
                </div>
                <div className="rounded-xl border border-primary/40 bg-primary/5 p-4">
                  <p className="text-xs font-medium text-primary">Total projetado da fatura</p>
                  <p className="mt-1 text-xl font-bold">
                    {formatarMoedaBRL(usagePreview.previa.total_estimado)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    Corte: {formatarDataHoraBR(usagePreview.previa.inicio_cobranca_variavel)}
                  </p>
                </div>
              </div>

              {usagePreview.previa.pedidos_pap.faixas.length > 0 ? (
                <div className="overflow-x-auto rounded-xl border border-border bg-card">
                  <div className="border-b border-border px-4 py-2.5 text-xs font-semibold uppercase text-muted-foreground">
                    Detalhamento de Pedidos PAP / O.S. por faixa ({usagePreview.previa.modo_faixa_pedido})
                  </div>
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2">Faixa</th>
                        <th className="px-4 py-2">Quantidade</th>
                        <th className="px-4 py-2">Valor unitário</th>
                        <th className="px-4 py-2 text-right">Subtotal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {usagePreview.previa.pedidos_pap.faixas.map((fx, i) => (
                        <tr key={i}>
                          <td className="px-4 py-2">
                            {fx.ate === null ? `${fx.de}+ pedidos` : `${fx.de} a ${fx.ate} pedidos`}
                          </td>
                          <td className="px-4 py-2">{fx.quantidade}</td>
                          <td className="px-4 py-2">{formatarMoedaBRL(fx.valor_unitario)}</td>
                          <td className="px-4 py-2 text-right font-medium">
                            {formatarMoedaBRL(fx.subtotal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}

              {/* Vendas elegíveis pendentes para conferência com a Esteira */}
              <div className="overflow-x-auto rounded-xl border border-border bg-card">
                <div className="border-b border-border px-4 py-2.5 text-xs font-semibold uppercase text-muted-foreground">
                  Vendas elegíveis pendentes de faturamento (amostra de até{" "}
                  {usagePreview.vendas_pendentes?.length ?? 0} registro(s))
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2">ID</th>
                      <th className="px-4 py-2">Pedido PAP / O.S.</th>
                      <th className="px-4 py-2">Tipo</th>
                      <th className="px-4 py-2">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {(usagePreview.vendas_pendentes || []).map((v, i) => (
                      <tr key={`${v.tipo}-${v.venda_id}-${i}`}>
                        <td className="px-4 py-2 font-mono text-xs">#{v.venda_id}</td>
                        <td className="px-4 py-2 font-mono text-xs">{v.pedido_pap || "—"}</td>
                        <td className="px-4 py-2">
                          <Badge tom={v.tipo === "VENDA_INSTALADA" ? "positivo" : "marca"}>
                            {v.tipo === "VENDA_INSTALADA" ? "Instalada (GROSS)" : "Pedido PAP"}
                          </Badge>
                        </td>
                        <td className="px-4 py-2 text-xs text-muted-foreground">
                          {formatarDataFlexivelBR(v.data)}
                        </td>
                      </tr>
                    ))}
                    {(usagePreview.vendas_pendentes || []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-muted-foreground">
                          Nenhuma venda elegível pendente para o corte atual.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>

              <div className="overflow-x-auto rounded-xl border border-border bg-card">
                <div className="border-b border-border px-4 py-2.5 text-xs font-semibold uppercase text-muted-foreground">
                  Últimos lançamentos já faturados ({usagePreview.ultimos_lancamentos.length})
                </div>
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2">Venda ID</th>
                      <th className="px-4 py-2">Pedido PAP / O.S.</th>
                      <th className="px-4 py-2">Evento</th>
                      <th className="px-4 py-2">Invoice Stripe</th>
                      <th className="px-4 py-2">Faturado em</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {usagePreview.ultimos_lancamentos.map((l) => (
                      <tr key={l.id}>
                        <td className="px-4 py-2 font-mono text-xs">#{l.venda_id}</td>
                        <td className="px-4 py-2 font-mono text-xs">
                          {l.pedido_pap_snapshot || "—"}
                        </td>
                        <td className="px-4 py-2">
                          <Badge tom={l.tipo_evento === "VENDA_INSTALADA" ? "positivo" : "marca"}>
                            {l.tipo_evento === "VENDA_INSTALADA" ? "Taxa GROSS" : "Pedido PAP"}
                          </Badge>
                        </td>
                        <td className="px-4 py-2 font-mono text-xs">{l.stripe_invoice_id}</td>
                        <td className="px-4 py-2 text-xs text-muted-foreground">
                          {formatarDataHoraBR(l.criado_em)}
                        </td>
                      </tr>
                    ))}
                    {usagePreview.ultimos_lancamentos.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-6 text-center text-muted-foreground">
                          Nenhum consumo variável consolidado em fatura ainda para esta empresa.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {aba === "webhooks" ? (
        <div className="max-h-[calc(100dvh-185px)] overflow-auto rounded-xl border border-border bg-card">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 text-xs uppercase text-muted-foreground backdrop-blur">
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
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {editandoPlano ? `Editar plano ${editandoPlano.nome}` : "Novo plano SaaS"}
              </h2>
              <button
                type="button"
                onClick={fecharModalPlano}
                className="rounded p-1 hover:bg-muted"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>
            <form onSubmit={salvarPlano} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Nome</label>
                  <Input required value={pNome} onChange={(e) => setPNome(e.target.value)} />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Valor mensal fixo (R$)</label>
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

              {/* Seção Cobrança Híbrida */}
              <div className="space-y-3 rounded-xl border border-border bg-muted/20 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={pCobraPorUso}
                      onChange={(e) => setPCobraPorUso(e.target.checked)}
                      className="size-4 rounded border-border accent-primary"
                    />
                    Habilitar cobrança por uso (Pedidos PAP + Taxa GROSS)
                  </label>
                  <Button
                    type="button"
                    variante="contorno"
                    tamanho="pequeno"
                    onClick={preencherTabelaPadraoSimulador}
                  >
                    <Sparkles className="size-3.5" />
                    Preencher tabela padrão Simulador
                  </Button>
                </div>

                {pCobraPorUso ? (
                  <div className="space-y-3 pt-1">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium">
                          Valor de Setup (R$)
                        </label>
                        <Input
                          value={pValorSetup}
                          onChange={(e) => setPValorSetup(e.target.value)}
                          placeholder="1197.00"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">
                          Taxa GROSS / Instalada (R$)
                        </label>
                        <Input
                          value={pValorInstalada}
                          onChange={(e) => setPValorInstalada(e.target.value)}
                          placeholder="6.00"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium">Modo das faixas</label>
                        <select
                          aria-label="Modo das faixas"
                          value={pModoFaixa}
                          onChange={(e) =>
                            setPModoFaixa(e.target.value as "GRADUADO" | "VOLUME")
                          }
                          className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground"
                        >
                          <option value="GRADUADO">Graduado — progressivo</option>
                          <option value="VOLUME">Volume — faixa total</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold uppercase text-muted-foreground">
                          Faixas de cobrança por Pedido PAP
                        </span>
                        <Button
                          type="button"
                          variante="contorno"
                          tamanho="pequeno"
                          onClick={adicionarFaixa}
                        >
                          <Plus className="size-3.5" />
                          Adicionar faixa
                        </Button>
                      </div>
                      <div className="space-y-1.5">
                        {pFaixas.map((fx, idx) => {
                          const ehUltima = idx === pFaixas.length - 1;
                          const inicio = idx === 0 ? 1 : Number(pFaixas[idx - 1]?.ate || 0) + 1;
                          return (
                            <div
                              key={idx}
                              className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 rounded-lg border border-border bg-background p-2"
                            >
                              <div>
                                <label className="mb-0.5 block text-[11px] text-muted-foreground">
                                  {ehUltima
                                    ? `A partir de ${inicio} (aberta)`
                                    : `De ${inicio} até`}
                                </label>
                                {ehUltima ? (
                                  <Input disabled value="Sem limite (aberta)" />
                                ) : (
                                  <Input
                                    required
                                    type="number"
                                    min={inicio}
                                    value={fx.ate}
                                    onChange={(e) => atualizarFaixa(idx, "ate", e.target.value)}
                                  />
                                )}
                              </div>
                              <div>
                                <label className="mb-0.5 block text-[11px] text-muted-foreground">
                                  Valor unitário (R$)
                                </label>
                                <Input
                                  required
                                  value={fx.valor_unitario}
                                  onChange={(e) =>
                                    atualizarFaixa(idx, "valor_unitario", e.target.value)
                                  }
                                  placeholder="0.70"
                                />
                              </div>
                              <div className="pt-4">
                                <button
                                  type="button"
                                  disabled={ehUltima || pFaixas.length <= 1}
                                  onClick={() => removerFaixa(idx)}
                                  className="rounded p-1.5 text-muted-foreground hover:bg-muted hover:text-destructive disabled:opacity-30"
                                  aria-label="Remover faixa"
                                >
                                  <Trash2 className="size-4" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>

              <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs">
                <p className="font-medium text-foreground">Sincronização automática Stripe</p>
                <p className="mt-0.5 text-muted-foreground">
                  Produto e preço recorrente mensal em BRL são criados e atualizados automaticamente
                  na Stripe ao salvar. Se o valor mensal mudar, um novo preço é criado e o antigo é
                  arquivado.
                </p>
                {editandoPlano ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tom={editandoPlano.stripe_product_id ? "positivo" : "neutro"}>
                      Product: {editandoPlano.stripe_product_id || "A criar"}
                    </Badge>
                    <Badge tom={editandoPlano.stripe_price_id ? "positivo" : "neutro"}>
                      Price: {editandoPlano.stripe_price_id || "A criar"}
                    </Badge>
                  </div>
                ) : null}
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Features (JSON)</label>
                <textarea
                  rows={3}
                  value={pFeatures}
                  onChange={(e) => setPFeatures(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background p-2.5 font-mono text-xs"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variante="contorno"
                  disabled={pendente}
                  onClick={fecharModalPlano}
                >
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
      <ModalPadrao
        aberto={modalCheckout}
        onAbertoChange={(aberto) => {
          setModalCheckout(aberto);
          if (!aberto) setCheckoutUrlGerado(null);
        }}
        titulo="Gerar link de Checkout Stripe"
        subtitulo="Selecione a empresa e o plano para gerar um link seguro de assinatura recorrente."
        rotuloCancelar="Fechar"
        rotuloAcao={pendente ? "Gerando…" : "Gerar link"}
        loading={pendente}
        acaoDesabilitada={!tenantCheckout}
        onAcao={gerarCheckout}
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Empresa</label>
            <select
              aria-label="Empresa para checkout"
              value={tenantCheckout}
              disabled={pendente}
              onChange={(e) => setTenantCheckout(e.target.value)}
              className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground disabled:opacity-60"
            >
              {tenants.map((t) => (
                <option key={t.id} value={t.slug}>
                  {t.nome} ({t.slug})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              Plano Stripe
            </label>
            <select
              aria-label="Plano Stripe para checkout"
              value={planoCheckout}
              disabled={pendente}
              onChange={(e) => setPlanoCheckout(e.target.value)}
              className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground disabled:opacity-60"
            >
              {planos.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome} — {formatarMoedaBRL(p.preco_mensal)}
                  {p.cobra_por_uso ? " + Uso" : ""}{" "}
                  {p.stripe_price_id ? "(Sincronizado)" : "(Sincroniza automaticamente)"}
                </option>
              ))}
            </select>
          </div>
          {checkoutUrlGerado ? (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-muted/40 p-2.5 text-xs">
              <span className="min-w-0 flex-1 truncate font-mono">{checkoutUrlGerado}</span>
              <Button
                type="button"
                variante="contorno"
                tamanho="pequeno"
                onClick={() => copiarTexto(checkoutUrlGerado)}
              >
                {copiadoUrl === checkoutUrlGerado ? (
                  <>
                    <Check className="size-3.5" />
                    Copiado
                  </>
                ) : (
                  <>
                    <Copy className="size-3.5" />
                    Copiar
                  </>
                )}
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
      </ModalPadrao>
    </div>
  );
}
