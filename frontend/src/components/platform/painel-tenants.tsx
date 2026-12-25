"use client";

import {
  Activity,
  AlertTriangle,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  KeyRound,
  MoreHorizontal,
  PauseCircle,
  Pencil,
  PlayCircle,
  Plus,
  Receipt,
  Search,
  ShieldAlert,
  Unlock,
  UserCheck,
  Users,
  X,
  Zap,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { AbaTelefoniaPlataforma } from "@/components/platform/aba-telefonia-plataforma";
import { Badge, type TomDoSelo } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import {
  alterarStatusTenantPlataforma,
  atualizarTenantPlataforma,
  criarAssinaturaFaturaTenant,
  criarCobrancaAvulsaTenant,
  criarTenantPlataforma,
  desbloquearUsuarioTenant,
  gerarLinkCheckoutTenant,
  iniciarImpersonation,
  listarUsuariosDoTenant,
  resetarSenhaUsuarioTenant,
} from "@/lib/acoes-platform";
import { nomeDoStatus, type PlatformRole } from "@/lib/modelos";
import {
  STATUS_ASSINATURA_OPCOES,
  STATUS_TENANT_OPCOES,
  formatarDataHoraBR,
  formatarMoedaBRL,
  type PlatformClientUser,
  type PlatformPlan,
  type PlatformTenant,
  type PlatformUsagePreview,
} from "@/lib/platform-modelos";
import { sugerirSlug } from "@/lib/plataforma-modelos";

function tomStatus(status: string | null | undefined): TomDoSelo {
  const s = (status || "").toUpperCase();
  if (s === "ACTIVE") return "positivo";
  if (s === "TRIAL") return "marca";
  if (s === "PAST_DUE") return "alerta";
  if (s === "SUSPENDED" || s === "CANCELED" || s === "PENDING_PAYMENT") return "negativo";
  return "neutro";
}

type AbaCobranca = "checkout" | "fatura" | "avulsa";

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

export function PainelTenants({
  tenants,
  planos,
  papel,
}: {
  tenants: PlatformTenant[];
  planos: PlatformPlan[];
  papel: PlatformRole;
}) {
  const router = useRouter();
  const ehAdmin = papel === "PLATFORM_ADMIN";
  const [busca, setBusca] = useState("");
  const [statusFiltro, setStatusFiltro] = useState("");
  const [pendente, iniciarTransicao] = useTransition();
  const [feedback, setFeedback] = useState<{
    tipo: "ok" | "alerta" | "erro";
    texto: string;
  } | null>(null);
  const [credencialGerada, setCredencialGerada] = useState<{
    titulo: string;
    username: string;
    senha: string;
  } | null>(null);

  // Modal Criar/Editar Empresa
  const [modalAberto, setModalAberto] = useState(false);
  const [editando, setEditando] = useState<PlatformTenant | null>(null);
  const [formNome, setFormNome] = useState("");
  const [formSlug, setFormSlug] = useState("");
  const [formCnpj, setFormCnpj] = useState("");
  const [formEmailFinanceiro, setFormEmailFinanceiro] = useState("");
  const [formStatus, setFormStatus] = useState("active");
  const [formPlano, setFormPlano] = useState<string>("");
  const [formCarencia, setFormCarencia] = useState("0");
  const [formInicioVariavel, setFormInicioVariavel] = useState("");
  const [abaModal, setAbaModal] = useState<"dados" | "telefonia">("dados");

  // Modal Prévia de Consumo Variável (BFF GET com AbortController + reqIdRef)
  const [consumoTenant, setConsumoTenant] = useState<PlatformTenant | null>(null);
  const [usagePreview, setUsagePreview] = useState<PlatformUsagePreview | null>(null);
  const [carregandoConsumo, setCarregandoConsumo] = useState(false);
  const [erroConsumo, setErroConsumo] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const abortConsumoRef = useRef<AbortController | null>(null);
  const reqIdConsumoRef = useRef(0);
  const reqIdUsuariosRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortConsumoRef.current?.abort();
      abortConsumoRef.current = null;
      reqIdConsumoRef.current += 1;
      reqIdUsuariosRef.current += 1;
    };
  }, []);

  // Modal Cobrar Empresa (3 abas)
  const [cobrancaTenant, setCobrancaTenant] = useState<PlatformTenant | null>(null);
  const [abaCobranca, setAbaCobranca] = useState<AbaCobranca>("checkout");
  const [cPlanoId, setCPlanoId] = useState("");
  const [cDiasVencimento, setCDiasVencimento] = useState("5");
  const [cDescricaoAvulsa, setCDescricaoAvulsa] = useState("Taxa de Implantação / Setup Fhub");
  const [cValorAvulso, setCValorAvulso] = useState("500.00");
  const [erroCobranca, setErroCobranca] = useState<string | null>(null);
  const [resultadoCobranca, setResultadoCobranca] = useState<{
    titulo: string;
    url: string;
    pdf?: string;
  } | null>(null);
  const [copiadoLink, setCopiadoLink] = useState(false);

  // Modal Suporte (Usuários do Tenant)
  const [suporteTenant, setSuporteTenant] = useState<PlatformTenant | null>(null);
  const [usuariosTenant, setUsuariosTenant] = useState<PlatformClientUser[]>([]);
  const [carregandoUsuarios, setCarregandoUsuarios] = useState(false);

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return tenants.filter((t) => {
      if (statusFiltro && t.status.toUpperCase() !== statusFiltro) return false;
      if (!q) return true;
      return (
        t.nome.toLowerCase().includes(q) ||
        t.slug.toLowerCase().includes(q) ||
        (t.cnpj || "").toLowerCase().includes(q) ||
        (t.email_financeiro || "").toLowerCase().includes(q)
      );
    });
  }, [tenants, busca, statusFiltro]);

  function abrirCriacao() {
    setEditando(null);
    setFormNome("");
    setFormSlug("");
    setFormCnpj("");
    setFormEmailFinanceiro("");
    setFormStatus("trial");
    setFormPlano(planos[0] ? String(planos[0].id) : "");
    setFormCarencia("5");
    setFormInicioVariavel("");
    setModalAberto(true);
  }

  function abrirEdicao(t: PlatformTenant) {
    setEditando(t);
    setFormNome(t.nome);
    setFormSlug(t.slug);
    setFormCnpj(t.cnpj || "");
    setFormEmailFinanceiro(t.email_financeiro || "");
    setFormStatus(t.assinatura?.status || "active");
    setFormPlano(t.assinatura?.plano ? String(t.assinatura.plano) : "");
    setFormCarencia(String(t.assinatura?.dias_carencia ?? 0));
    setFormInicioVariavel(isoParaDatetimeLocalSP(t.assinatura?.inicio_cobranca_variavel));
    setAbaModal("dados");
    setModalAberto(true);
  }

  function fecharModalConsumo() {
    reqIdConsumoRef.current += 1;
    abortConsumoRef.current?.abort();
    abortConsumoRef.current = null;
    setConsumoTenant(null);
    setUsagePreview(null);
    setErroConsumo(null);
    setCarregandoConsumo(false);
  }

  async function abrirPreviaConsumo(t: PlatformTenant) {
    abortConsumoRef.current?.abort();
    const controller = new AbortController();
    abortConsumoRef.current = controller;
    const reqId = ++reqIdConsumoRef.current;

    setConsumoTenant(t);
    setUsagePreview(null);
    setErroConsumo(null);
    setCarregandoConsumo(true);

    try {
      const resposta = await fetch(
        `/platform/billing/previa-consumo?slug=${encodeURIComponent(t.slug)}`,
        {
          method: "GET",
          cache: "no-store",
          signal: controller.signal,
          headers: { Accept: "application/json" },
        },
      );
      if (!mountedRef.current || reqId !== reqIdConsumoRef.current) return;
      if (resposta.status === 401) {
        window.location.href = "/sair";
        return;
      }
      const dados = (await resposta.json().catch(() => null)) as
        | (PlatformUsagePreview & { detail?: string; erro?: string })
        | null;
      if (!mountedRef.current || reqId !== reqIdConsumoRef.current) return;
      if (!resposta.ok || !dados || !dados.previa) {
        setErroConsumo(
          dados?.detail || dados?.erro || "Não foi possível carregar a prévia de consumo.",
        );
        return;
      }
      setUsagePreview(dados);
    } catch (erro) {
      if (
        (erro instanceof Error && erro.name === "AbortError") ||
        !mountedRef.current ||
        reqId !== reqIdConsumoRef.current
      ) {
        return;
      }
      setErroConsumo("Falha inesperada ao consultar a prévia de consumo.");
    } finally {
      if (mountedRef.current && reqId === reqIdConsumoRef.current) {
        abortConsumoRef.current = null;
        setCarregandoConsumo(false);
      }
    }
  }

  function fecharModalCobranca() {
    setCobrancaTenant(null);
    setErroCobranca(null);
    setResultadoCobranca(null);
    setCopiadoLink(false);
  }

  function fecharModalSuporte() {
    reqIdUsuariosRef.current += 1;
    setSuporteTenant(null);
    setUsuariosTenant([]);
    setCarregandoUsuarios(false);
  }

  function abrirCobranca(t: PlatformTenant) {
    setCobrancaTenant(t);
    setAbaCobranca("checkout");
    setCPlanoId(
      t.assinatura?.plano
        ? String(t.assinatura.plano)
        : planos[0]
          ? String(planos[0].id)
          : "",
    );
    setCDiasVencimento("5");
    setCDescricaoAvulsa("Taxa de Implantação / Setup Fhub");
    setCValorAvulso("500.00");
    setErroCobranca(null);
    setResultadoCobranca(null);
    setCopiadoLink(false);
  }

  function copiarUrl(url: string) {
    void navigator.clipboard.writeText(url);
    setCopiadoLink(true);
    setTimeout(() => setCopiadoLink(false), 2000);
  }

  function salvarModal(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    iniciarTransicao(async () => {
      if (!editando) {
        const res = await criarTenantPlataforma({
          nome: formNome,
          slug: formSlug,
          cnpj: formCnpj,
          email_financeiro: formEmailFinanceiro || undefined,
          assinatura_status: formStatus,
          assinatura_plano: formPlano ? Number(formPlano) : undefined,
          dias_carencia: Number(formCarencia) || 0,
        });
        if (res.erro) {
          setFeedback({ tipo: "erro", texto: res.erro });
          return;
        }
        setModalAberto(false);
        setFeedback({
          tipo: res.aviso ? "alerta" : "ok",
          texto: res.aviso || res.mensagem || "Empresa criada.",
        });
        if (res.acessoInicial) {
          setCredencialGerada({
            titulo: `Acesso inicial do gestor (${formNome})`,
            username: res.acessoInicial.username,
            senha: res.acessoInicial.senha,
          });
        }
        router.refresh();
      } else {
        const payloadEdicao: Record<string, unknown> = {
          nome: formNome,
          cnpj: formCnpj,
          email_financeiro: formEmailFinanceiro,
          assinatura_status: formStatus,
          assinatura_plano: formPlano ? Number(formPlano) : undefined,
          dias_carencia: Number(formCarencia) || 0,
        };
        const inicioOriginal = isoParaDatetimeLocalSP(editando.assinatura?.inicio_cobranca_variavel);
        if (formInicioVariavel !== inicioOriginal) {
          payloadEdicao.inicio_cobranca_variavel = formInicioVariavel || null;
        }
        const res = await atualizarTenantPlataforma(editando.slug, payloadEdicao);
        if (res.erro) {
          setFeedback({ tipo: "erro", texto: res.erro });
          return;
        }
        setModalAberto(false);
        setFeedback({
          tipo: res.aviso ? "alerta" : "ok",
          texto: res.aviso || res.mensagem || "Empresa atualizada.",
        });
        router.refresh();
      }
    });
  }

  function executarCobranca(e: React.FormEvent) {
    e.preventDefault();
    if (!cobrancaTenant) return;
    setErroCobranca(null);
    setResultadoCobranca(null);
    setCopiadoLink(false);

    iniciarTransicao(async () => {
      if (abaCobranca === "checkout") {
        const res = await gerarLinkCheckoutTenant(
          cobrancaTenant.slug,
          cPlanoId ? Number(cPlanoId) : undefined,
        );
        if (res.erro) {
          setErroCobranca(res.erro);
          return;
        }
        setResultadoCobranca({
          titulo: "Link de Checkout (Cartão / Recorrente) gerado",
          url: res.checkoutUrl || "",
        });
        router.refresh();
        return;
      }

      if (abaCobranca === "fatura") {
        const res = await criarAssinaturaFaturaTenant(cobrancaTenant.slug, {
          plano_id: cPlanoId ? Number(cPlanoId) : undefined,
          dias_vencimento: Number(cDiasVencimento) || 5,
        });
        if (res.erro) {
          setErroCobranca(res.erro);
          return;
        }
        setResultadoCobranca({
          titulo: "Assinatura por Fatura/Boleto criada e enviada",
          url: res.invoiceUrl || "",
          pdf: res.invoicePdf,
        });
        router.refresh();
        return;
      }

      const res = await criarCobrancaAvulsaTenant(cobrancaTenant.slug, {
        descricao: cDescricaoAvulsa,
        valor: cValorAvulso.replace(",", "."),
        dias_vencimento: Number(cDiasVencimento) || 5,
      });
      if (res.erro) {
        setErroCobranca(res.erro);
        return;
      }
      setResultadoCobranca({
        titulo: "Cobrança Avulsa emitida e enviada",
        url: res.invoiceUrl || "",
        pdf: res.invoicePdf,
      });
      router.refresh();
    });
  }

  async function abrirSuporteUsuarios(t: PlatformTenant) {
    const reqId = ++reqIdUsuariosRef.current;
    setSuporteTenant(t);
    setUsuariosTenant([]);
    setCarregandoUsuarios(true);
    try {
      const res = await listarUsuariosDoTenant(t.slug);
      if (!mountedRef.current || reqId !== reqIdUsuariosRef.current) return;
      if (res.erro) {
        setFeedback({ tipo: "erro", texto: res.erro });
        return;
      }
      setUsuariosTenant(res.usuarios || []);
    } finally {
      if (mountedRef.current && reqId === reqIdUsuariosRef.current) {
        setCarregandoUsuarios(false);
      }
    }
  }

  function renderizarMenuAcoes(t: PlatformTenant, suspensa: boolean) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variante="contorno"
            tamanho="pequeno"
            disabled={pendente}
            aria-label={`Mais ações para ${t.nome}`}
            className="px-2"
          >
            <MoreHorizontal className="size-3.5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-48">
          {ehAdmin ? (
            <DropdownMenuItem onSelect={() => abrirCobranca(t)}>
              <CreditCard aria-hidden="true" />
              Cobrar Empresa
            </DropdownMenuItem>
          ) : null}
          {ehAdmin && t.assinatura?.cobra_por_uso ? (
            <DropdownMenuItem onSelect={() => void abrirPreviaConsumo(t)}>
              <Activity aria-hidden="true" />
              Consumo
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => void abrirSuporteUsuarios(t)}>
            <Users aria-hidden="true" />
            Usuários
          </DropdownMenuItem>
          {ehAdmin ? (
            <>
              <DropdownMenuItem onSelect={() => abrirEdicao(t)}>
                <Pencil aria-hidden="true" />
                Editar
              </DropdownMenuItem>
              {!t.matriz ? (
                <>
                  <DropdownMenuSeparator />
                  {suspensa ? (
                    <DropdownMenuItem
                      onSelect={() =>
                        iniciarTransicao(async () => {
                          const res = await alterarStatusTenantPlataforma(t.slug, "activate");
                          const msg = res.erro || "Empresa reativada.";
                          setFeedback({ tipo: res.erro ? "erro" : "ok", texto: msg });
                          if (res.erro) toast.error(msg);
                          else {
                            toast.success(msg);
                            router.refresh();
                          }
                        })
                      }
                    >
                      <PlayCircle aria-hidden="true" />
                      Reativar
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      className="text-destructive data-[highlighted]:bg-destructive/10 data-[highlighted]:text-destructive [&_svg]:text-destructive"
                      onSelect={() =>
                        iniciarTransicao(async () => {
                          const res = await alterarStatusTenantPlataforma(t.slug, "suspend");
                          const msg = res.erro || "Empresa suspensa.";
                          setFeedback({ tipo: res.erro ? "erro" : "ok", texto: msg });
                          if (res.erro) toast.error(msg);
                          else {
                            toast.success(msg);
                            router.refresh();
                          }
                        })
                      }
                    >
                      <PauseCircle aria-hidden="true" />
                      Suspender
                    </DropdownMenuItem>
                  )}
                </>
              ) : null}
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
        <div className="flex items-center gap-2">
          <h1 className="text-lg font-semibold tracking-tight">Empresas</h1>
          <span className="text-xs text-muted-foreground tabular-nums">
            ({filtrados.length}/{tenants.length})
          </span>
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-1.5">
          <div className="relative min-w-[180px] max-w-xs flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder={ehAdmin ? "Buscar empresa, CNPJ..." : "Buscar empresa ou slug..."}
              aria-label="Buscar empresa"
              className="h-control-compact pl-8 text-xs"
            />
          </div>
          <select
            aria-label="Filtrar por status"
            value={statusFiltro}
            onChange={(e) => setStatusFiltro(e.target.value)}
            className="h-control-compact rounded-md border border-input bg-card px-2.5 text-xs text-foreground"
          >
            {STATUS_TENANT_OPCOES.map((op) => (
              <option key={op.valor} value={op.valor}>
                {op.rotulo}
              </option>
            ))}
          </select>
          {ehAdmin ? (
            <Button type="button" tamanho="pequeno" onClick={abrirCriacao}>
              <Plus className="size-3.5" />
              Nova empresa
            </Button>
          ) : null}
        </div>
      </div>

      {feedback ? (
        <div
          className={`flex items-start justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-sm ${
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

      {credencialGerada ? (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-semibold">{credencialGerada.titulo}</p>
              <p className="mt-1 text-muted-foreground">
                Anote agora: a senha temporária é exibida uma única vez e exige troca no primeiro
                login.
              </p>
              <div className="mt-2 flex flex-wrap gap-4 font-mono text-xs">
                <span>
                  Usuário: <strong>{credencialGerada.username}</strong>
                </span>
                <span>
                  Senha: <strong>{credencialGerada.senha}</strong>
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCredencialGerada(null)}
              className="rounded p-1 hover:bg-black/5 dark:hover:bg-white/10"
              aria-label="Fechar aviso de senha"
            >
              <X className="size-4" />
            </button>
          </div>
        </div>
      ) : null}

      {/* Cards mobile (< md) */}
      <ul className="space-y-2 md:hidden">
        {filtrados.length === 0 ? (
          <li className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Nenhuma empresa encontrada para este filtro.
          </li>
        ) : (
          filtrados.map((t) => {
            const suspensa =
              t.assinatura?.status === "suspended" || t.assinatura?.status === "canceled";
            return (
              <li key={t.id} className="rounded-xl border border-border bg-card p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-medium">
                      <span className="truncate">{t.nome}</span>
                      {t.matriz ? <Badge tom="marca">Matriz</Badge> : null}
                    </div>
                    <div className="truncate text-xs text-muted-foreground">
                      /{t.slug} {t.cnpj ? `· ${t.cnpj}` : ""}
                    </div>
                  </div>
                  <Badge tom={tomStatus(t.assinatura?.status || t.status)}>
                    {nomeDoStatus(t.assinatura?.status || t.status)}
                  </Badge>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                  <span>
                    Plano: <strong className="text-foreground">{t.assinatura?.plano_nome || "Sem plano"}</strong>
                  </span>
                  {ehAdmin ? (
                    <span className="tabular-nums">
                      Mensal:{" "}
                      <strong className="text-foreground">
                        {formatarMoedaBRL(t.assinatura?.preco_mensal)}
                      </strong>
                    </span>
                  ) : null}
                  <span className="tabular-nums">
                    Usuários: <strong className="text-foreground">{t.usuarios_ativos}</strong>
                  </span>
                </div>

                <div className="mt-2.5 flex items-center justify-end gap-1.5 border-t border-border pt-2">
                  <Button
                    type="button"
                    variante="contorno"
                    tamanho="pequeno"
                    disabled={pendente}
                    onClick={() =>
                      iniciarTransicao(async () => {
                        const res = await iniciarImpersonation(
                          t.slug,
                          "Acesso assistido pelo Backoffice",
                        );
                        if (res?.erro) {
                          setFeedback({ tipo: "erro", texto: res.erro });
                          toast.error(res.erro);
                        }
                      })
                    }
                  >
                    <UserCheck className="size-3.5" />
                    Acessar
                  </Button>
                  {renderizarMenuAcoes(t, suspensa)}
                </div>
              </li>
            );
          })
        )}
      </ul>

      {/* Tabela desktop (>= md) com sticky thead e ações sem wrap */}
      <div className="hidden max-h-[calc(100dvh-155px)] overflow-auto rounded-xl border border-border bg-card md:block">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 z-10 border-b border-border bg-muted/95 text-xs uppercase text-muted-foreground backdrop-blur">
            <tr>
              <th className="px-3.5 py-2.5">Empresa</th>
              <th className="px-3.5 py-2.5">Status</th>
              <th className="px-3.5 py-2.5">Plano</th>
              {ehAdmin ? <th className="px-3.5 py-2.5">Valor mensal</th> : null}
              <th className="px-3.5 py-2.5">Usuários</th>
              <th className="px-3.5 py-2.5 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {filtrados.map((t) => {
              const suspensa =
                t.assinatura?.status === "suspended" || t.assinatura?.status === "canceled";
              return (
                <tr key={t.id} className="hover:bg-muted/30">
                  <td className="px-3.5 py-2.5">
                    <div className="font-medium">
                      {t.nome}{" "}
                      {t.matriz ? (
                        <Badge tom="marca" className="ml-1">
                          Matriz
                        </Badge>
                      ) : null}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      /{t.slug} {t.cnpj ? `· ${t.cnpj}` : ""}
                      {ehAdmin && t.email_financeiro ? ` · ${t.email_financeiro}` : ""}
                    </div>
                  </td>
                  <td className="px-3.5 py-2.5">
                    <Badge tom={tomStatus(t.assinatura?.status || t.status)}>
                      {nomeDoStatus(t.assinatura?.status || t.status)}
                    </Badge>
                    {t.assinatura?.dias_carencia ? (
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        Carência: {t.assinatura.dias_carencia}d
                      </div>
                    ) : null}
                  </td>
                  <td className="px-3.5 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span>{t.assinatura?.plano_nome || "Sem plano"}</span>
                      {ehAdmin && t.assinatura?.cobra_por_uso ? (
                        <Badge tom="marca">Uso</Badge>
                      ) : null}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      Limite: {t.assinatura?.max_usuarios ?? "—"} usuários
                    </div>
                  </td>
                  {ehAdmin ? (
                    <td className="px-3.5 py-2.5 font-medium tabular-nums">
                      {formatarMoedaBRL(t.assinatura?.preco_mensal)}
                    </td>
                  ) : null}
                  <td className="px-3.5 py-2.5 tabular-nums">{t.usuarios_ativos}</td>
                  <td className="px-3.5 py-2.5">
                    <div className="flex flex-nowrap items-center justify-end gap-1.5 whitespace-nowrap">
                      <Button
                        type="button"
                        variante="contorno"
                        tamanho="pequeno"
                        disabled={pendente}
                        onClick={() =>
                          iniciarTransicao(async () => {
                            const res = await iniciarImpersonation(
                              t.slug,
                              "Acesso assistido pelo Backoffice",
                            );
                            if (res?.erro) {
                              setFeedback({ tipo: "erro", texto: res.erro });
                              toast.error(res.erro);
                            }
                          })
                        }
                      >
                        <UserCheck className="size-3.5" />
                        Acessar
                      </Button>
                      {renderizarMenuAcoes(t, suspensa)}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtrados.length === 0 ? (
              <tr>
                <td
                  colSpan={ehAdmin ? 6 : 5}
                  className="px-4 py-8 text-center text-muted-foreground"
                >
                  Nenhuma empresa encontrada para este filtro.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {/* Modal Criar / Editar Empresa */}
      {modalAberto && ehAdmin ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className={`max-h-[90vh] w-full overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl ${editando ? "max-w-2xl" : "max-w-lg"}`}>
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {editando ? `Editar ${editando.nome}` : "Nova empresa (Tenant)"}
              </h2>
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                className="rounded p-1 hover:bg-muted"
                aria-label="Fechar modal"
              >
                <X className="size-4" />
              </button>
            </div>
            {editando ? (
              <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1">
                {(
                  [
                    { id: "dados", rotulo: "Dados da Empresa" },
                    { id: "telefonia", rotulo: "Telefonia" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAbaModal(item.id)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium ${
                      abaModal === item.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {item.rotulo}
                  </button>
                ))}
              </div>
            ) : null}
            {editando && abaModal === "telefonia" ? (
              <AbaTelefoniaPlataforma empresaId={editando.id} />
            ) : (
            <form onSubmit={salvarModal} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Nome da empresa</label>
                <Input
                  required
                  value={formNome}
                  onChange={(e) => {
                    setFormNome(e.target.value);
                    if (!editando) setFormSlug(sugerirSlug(e.target.value));
                  }}
                />
              </div>
              {!editando ? (
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Slug (identificador na URL)
                  </label>
                  <Input
                    required
                    value={formSlug}
                    onChange={(e) => setFormSlug(e.target.value.toLowerCase())}
                    placeholder="minha-telecom"
                  />
                </div>
              ) : null}
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">CNPJ (opcional)</label>
                  <Input
                    value={formCnpj}
                    onChange={(e) => setFormCnpj(e.target.value)}
                    placeholder="00.000.000/0001-00"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">E-mail financeiro</label>
                  <Input
                    type="email"
                    value={formEmailFinanceiro}
                    onChange={(e) => setFormEmailFinanceiro(e.target.value)}
                    placeholder="financeiro@empresa.com.br"
                  />
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">Plano SaaS</label>
                  <select
                    value={formPlano}
                    onChange={(e) => setFormPlano(e.target.value)}
                    className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground"
                  >
                    {planos.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome} ({formatarMoedaBRL(p.preco_mensal)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">Status da assinatura</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                    className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground"
                  >
                    {STATUS_ASSINATURA_OPCOES.map((s) => (
                      <option key={s.valor} value={s.valor}>
                        {s.rotulo}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Dias de carência em PAST_DUE
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={90}
                    value={formCarencia}
                    onChange={(e) => setFormCarencia(e.target.value)}
                  />
                </div>
                {editando ? (
                  <div>
                    <label className="mb-1 block text-xs font-medium">
                      Início cobrança variável (corte)
                    </label>
                    <Input
                      type="datetime-local"
                      value={formInicioVariavel}
                      onChange={(e) => setFormInicioVariavel(e.target.value)}
                    />
                  </div>
                ) : null}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variante="contorno" onClick={() => setModalAberto(false)}>
                  Cancelar
                </Button>
                <Button type="submit" disabled={pendente}>
                  {pendente ? "Salvando..." : editando ? "Salvar alterações" : "Criar empresa"}
                </Button>
              </div>
            </form>
            )}
          </div>
        </div>
      ) : null}

      {/* Modal Cobrar Empresa (Central de Cobranças Stripe) */}
      {cobrancaTenant && ehAdmin ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-xl rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">Cobrar Empresa — {cobrancaTenant.nome}</h2>
                <p className="text-xs text-muted-foreground">
                  E-mail financeiro:{" "}
                  <strong>{cobrancaTenant.email_financeiro || "não cadastrado"}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={fecharModalCobranca}
                className="rounded p-1 hover:bg-muted"
                aria-label="Fechar modal de cobrança"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="mb-4 grid grid-cols-3 gap-1 rounded-lg border border-border bg-muted/40 p-1">
              {[
                { id: "checkout", rotulo: "Link de Checkout", icone: CreditCard },
                { id: "fatura", rotulo: "Fatura / Boleto Mensal", icone: Receipt },
                { id: "avulsa", rotulo: "Cobrança Avulsa", icone: Zap },
              ].map((item) => {
                const Icone = item.icone;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setAbaCobranca(item.id as AbaCobranca);
                      setErroCobranca(null);
                      setResultadoCobranca(null);
                    }}
                    className={`flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                      abaCobranca === item.id
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    <Icone className="size-3.5 shrink-0" />
                    <span className="truncate">{item.rotulo}</span>
                  </button>
                );
              })}
            </div>

            {erroCobranca ? (
              <div className="mb-3 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {erroCobranca}
              </div>
            ) : null}

            {!cobrancaTenant.email_financeiro && abaCobranca !== "checkout" ? (
              <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100">
                Cadastre primeiro o <strong>E-mail financeiro</strong> clicando em{" "}
                <em>Editar</em> nesta empresa para emitir faturas ou boletos.
              </div>
            ) : null}

            <form onSubmit={executarCobranca} className="space-y-3">
              {abaCobranca === "checkout" ? (
                <>
                  <p className="text-xs text-muted-foreground">
                    Gera um link seguro do Stripe Checkout para o cliente assinar no cartão de
                    crédito com cobrança recorrente mensal.
                  </p>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Plano SaaS</label>
                    <select
                      value={cPlanoId}
                      onChange={(e) => setCPlanoId(e.target.value)}
                      className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground"
                    >
                      {planos.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nome} — {formatarMoedaBRL(p.preco_mensal)}
                        </option>
                      ))}
                    </select>
                  </div>
                </>
              ) : null}

              {abaCobranca === "fatura" ? (
                <>
                  <p className="text-xs text-muted-foreground">
                    Cria assinatura recorrente mensal com envio automático de fatura/boleto para o
                    e-mail financeiro da empresa.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium">Plano SaaS</label>
                      <select
                        value={cPlanoId}
                        onChange={(e) => setCPlanoId(e.target.value)}
                        className="h-control-form w-full rounded-lg border border-input bg-card px-3 text-sm text-foreground"
                      >
                        {planos.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.nome} — {formatarMoedaBRL(p.preco_mensal)}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">
                        Dias até o vencimento
                      </label>
                      <Input
                        required
                        type="number"
                        min={1}
                        max={60}
                        value={cDiasVencimento}
                        onChange={(e) => setCDiasVencimento(e.target.value)}
                      />
                    </div>
                  </div>
                </>
              ) : null}

              {abaCobranca === "avulsa" ? (
                <>
                  <p className="text-xs text-muted-foreground">
                    Emite uma cobrança única (ex.: taxa de setup, implantação ou treinamento) sem
                    alterar o ciclo da assinatura mensal.
                  </p>
                  <div>
                    <label className="mb-1 block text-xs font-medium">Descrição da cobrança</label>
                    <Input
                      required
                      value={cDescricaoAvulsa}
                      onChange={(e) => setCDescricaoAvulsa(e.target.value)}
                      placeholder="Taxa de Implantação / Setup"
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium">Valor (R$)</label>
                      <Input
                        required
                        value={cValorAvulso}
                        onChange={(e) => setCValorAvulso(e.target.value)}
                        placeholder="500.00"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">
                        Dias até o vencimento
                      </label>
                      <Input
                        required
                        type="number"
                        min={1}
                        max={60}
                        value={cDiasVencimento}
                        onChange={(e) => setCDiasVencimento(e.target.value)}
                      />
                    </div>
                  </div>
                </>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variante="contorno"
                  onClick={fecharModalCobranca}
                >
                  Fechar
                </Button>
                <Button
                  type="submit"
                  disabled={
                    pendente ||
                    (!cobrancaTenant.email_financeiro && abaCobranca !== "checkout")
                  }
                >
                  {pendente
                    ? "Processando..."
                    : abaCobranca === "checkout"
                      ? "Gerar link de Checkout"
                      : abaCobranca === "fatura"
                        ? "Criar assinatura por fatura"
                        : "Emitir cobrança avulsa"}
                </Button>
              </div>
            </form>

            {resultadoCobranca ? (
              <div className="mt-4 space-y-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3.5 text-xs text-emerald-950 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-100">
                <p className="font-semibold">
                  {resultadoCobranca.titulo}
                </p>
                {resultadoCobranca.url ? (
                  <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-background/80 p-2">
                    <span className="min-w-0 flex-1 truncate font-mono">
                      {resultadoCobranca.url}
                    </span>
                    <Button
                      type="button"
                      variante="contorno"
                      tamanho="pequeno"
                      onClick={() => copiarUrl(resultadoCobranca.url)}
                    >
                      {copiadoLink ? (
                        <>
                          <Check className="size-3.5" />
                          Copiado
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" />
                          Copiar link
                        </>
                      )}
                    </Button>
                    <a
                      href={resultadoCobranca.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                    >
                      Abrir <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                ) : null}
                {resultadoCobranca.pdf ? (
                  <div>
                    <a
                      href={resultadoCobranca.pdf}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline"
                    >
                      <FileText className="size-3.5" />
                      Abrir PDF da fatura
                    </a>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Modal Prévia de Consumo Variável */}
      {consumoTenant && ehAdmin ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">
                  Prévia de Consumo — {consumoTenant.nome}
                </h2>
                <p className="text-xs text-muted-foreground">
                  Ciclo aberto de Pedidos PAP + Taxa GROSS de vendas instaladas.
                </p>
              </div>
              <button
                type="button"
                onClick={fecharModalConsumo}
                className="rounded p-1 hover:bg-muted"
                aria-label="Fechar prévia de consumo"
              >
                <X className="size-4" />
              </button>
            </div>

            {erroConsumo ? (
              <div className="space-y-3">
                <div className="rounded-lg border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive">
                  {erroConsumo}
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variante="contorno"
                    onClick={() => void abrirPreviaConsumo(consumoTenant)}
                  >
                    Tentar novamente
                  </Button>
                  <Button type="button" variante="contorno" onClick={fecharModalConsumo}>
                    Fechar
                  </Button>
                </div>
              </div>
            ) : carregandoConsumo || !usagePreview ? (
              <div className="space-y-3 py-2">
                <div className="grid gap-3 sm:grid-cols-2">
                  <Skeleton className="h-20 w-full rounded-xl" />
                  <Skeleton className="h-20 w-full rounded-xl" />
                  <Skeleton className="h-20 w-full rounded-xl" />
                  <Skeleton className="h-20 w-full rounded-xl" />
                </div>
                <Skeleton className="h-28 w-full rounded-lg" />
              </div>
            ) : (
              <div className="space-y-4">
                {!usagePreview.previa.marco_corte_definido ? (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-500/15 dark:text-amber-100">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" />
                    <span>
                      Marco <strong>início da cobrança variável</strong> vazio (fail-safe: 0 vendas
                      elegíveis). Defina-o em <em>Editar</em> ou ative a assinatura.
                    </span>
                  </div>
                ) : null}

                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-border bg-background p-3.5">
                    <p className="text-xs text-muted-foreground">Mensalidade fixa</p>
                    <p className="mt-1 text-lg font-semibold">
                      {formatarMoedaBRL(usagePreview.previa.mensalidade_fixa)}
                    </p>
                    <p className="text-xs text-muted-foreground">{usagePreview.plano.nome}</p>
                  </div>
                  <div className="rounded-xl border border-primary/40 bg-primary/5 p-3.5">
                    <p className="text-xs font-medium text-primary">Total projetado</p>
                    <p className="mt-1 text-lg font-bold">
                      {formatarMoedaBRL(usagePreview.previa.total_estimado)}
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Corte: {formatarDataHoraBR(usagePreview.previa.inicio_cobranca_variavel)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-background p-3.5">
                    <p className="text-xs text-muted-foreground">
                      Pedidos PAP ({usagePreview.previa.modo_faixa_pedido})
                    </p>
                    <p className="mt-1 text-lg font-semibold">
                      {formatarMoedaBRL(usagePreview.previa.pedidos_pap.subtotal)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {usagePreview.previa.pedidos_pap.quantidade} pendente(s)
                    </p>
                  </div>
                  <div className="rounded-xl border border-border bg-background p-3.5">
                    <p className="text-xs text-muted-foreground">Taxa GROSS (Instaladas)</p>
                    <p className="mt-1 text-lg font-semibold">
                      {formatarMoedaBRL(usagePreview.previa.vendas_instaladas.subtotal)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {usagePreview.previa.vendas_instaladas.quantidade} un ×{" "}
                      {formatarMoedaBRL(usagePreview.previa.vendas_instaladas.valor_unitario)}
                    </p>
                  </div>
                </div>

                {usagePreview.previa.pedidos_pap.faixas.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-border">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-border bg-muted/40 uppercase text-muted-foreground">
                        <tr>
                          <th className="px-3 py-2">Faixa</th>
                          <th className="px-3 py-2">Qtd</th>
                          <th className="px-3 py-2">Unitário</th>
                          <th className="px-3 py-2 text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {usagePreview.previa.pedidos_pap.faixas.map((fx, i) => (
                          <tr key={i}>
                            <td className="px-3 py-2">
                              {fx.ate === null
                                ? `${fx.de}+ pedidos`
                                : `${fx.de} a ${fx.ate} pedidos`}
                            </td>
                            <td className="px-3 py-2">{fx.quantidade}</td>
                            <td className="px-3 py-2">{formatarMoedaBRL(fx.valor_unitario)}</td>
                            <td className="px-3 py-2 text-right font-medium">
                              {formatarMoedaBRL(fx.subtotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}

                <div className="flex justify-end">
                  <Button
                    type="button"
                    variante="contorno"
                    onClick={fecharModalConsumo}
                  >
                    Fechar
                  </Button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* Modal Suporte Operacional: Usuários do Tenant */}
      {suporteTenant ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-border bg-card p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-semibold">Usuários — {suporteTenant.nome}</h2>
                <p className="text-xs text-muted-foreground">
                  Ações de suporte operacional (reset de senha e desbloqueio) são auditadas no
                  PlatformAuditLog.
                </p>
              </div>
              <button
                type="button"
                onClick={fecharModalSuporte}
                className="rounded p-1 hover:bg-muted"
                aria-label="Fechar modal de usuários"
              >
                <X className="size-4" />
              </button>
            </div>

            {carregandoUsuarios ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                Carregando usuários...
              </p>
            ) : (
              <div className="max-h-[420px] overflow-y-auto rounded-lg border border-border">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted/40 text-xs uppercase text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Usuário</th>
                      <th className="px-3 py-2">Perfil</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-right">Suporte</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {usuariosTenant.map((u) => (
                      <tr key={u.id}>
                        <td className="px-3 py-2">
                          <div className="font-medium">{u.nome}</div>
                          <div className="text-xs text-muted-foreground">{u.username}</div>
                        </td>
                        <td className="px-3 py-2 text-xs">{u.perfil_nome || "—"}</td>
                        <td className="px-3 py-2">
                          <Badge tom={u.is_active ? "positivo" : "negativo"}>
                            {u.is_active ? "Ativo" : "Bloqueado"}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1.5">
                            <Button
                              type="button"
                              variante="contorno"
                              tamanho="pequeno"
                              disabled={pendente}
                              onClick={() =>
                                iniciarTransicao(async () => {
                                  const res = await resetarSenhaUsuarioTenant(
                                    suporteTenant.slug,
                                    u.id,
                                  );
                                  if (res.erro) {
                                    setFeedback({ tipo: "erro", texto: res.erro });
                                    return;
                                  }
                                  if (res.senhaTemporaria) {
                                    setCredencialGerada({
                                      titulo: `Nova senha temporária (${suporteTenant.nome})`,
                                      username: res.senhaTemporaria.username,
                                      senha: res.senhaTemporaria.senha,
                                    });
                                  }
                                })
                              }
                            >
                              <KeyRound className="size-3.5" />
                              Resetar senha
                            </Button>
                            {!u.is_active ? (
                              <Button
                                type="button"
                                variante="contorno"
                                tamanho="pequeno"
                                disabled={pendente}
                                onClick={() =>
                                  iniciarTransicao(async () => {
                                    const res = await desbloquearUsuarioTenant(
                                      suporteTenant.slug,
                                      u.id,
                                    );
                                    if (!res.erro) {
                                      setUsuariosTenant((prev) =>
                                        prev.map((item) =>
                                          item.id === u.id ? { ...item, is_active: true } : item,
                                        ),
                                      );
                                    }
                                    setFeedback({
                                      tipo: res.erro ? "erro" : "ok",
                                      texto: res.erro || "Usuário desbloqueado.",
                                    });
                                  })
                                }
                              >
                                <Unlock className="size-3.5" />
                                Desbloquear
                              </Button>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))}
                    {usuariosTenant.length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">
                          <ShieldAlert className="mx-auto mb-1 size-4" />
                          Nenhum usuário encontrado neste tenant.
                        </td>
                      </tr>
                    ) : null}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
