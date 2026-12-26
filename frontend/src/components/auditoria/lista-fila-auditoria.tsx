"use client";

import {
  Calendar,
  Check,
  ChevronDown,
  Clock,
  Copy,
  LifeBuoy,
  Phone,
  Search,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { consultarBiometriaBrPronto } from "@/lib/acoes-auditoria";
import {
  ACAO_INICIAL,
  formatarDataHoraCompacta,
  hojeIsoSaoPaulo,
  nomeStatusTratamento,
  type ContagemStatus,
  type VendaFilaAuditoria,
} from "@/lib/auditoria-modelos";
import { usePollingPausado, useRetomadaPolling } from "@/hooks/use-polling-pausado";
import { semAcentos } from "@/lib/cadastros-modelos";
import { cn } from "@/lib/utils";

function BotaoCopiar({
  valor,
  rotulo,
  sempreVisivel = false,
}: {
  valor: string;
  rotulo: string;
  sempreVisivel?: boolean;
}) {
  const [copiado, setCopiado] = useState(false);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(valor);
      setCopiado(true);
      toast.success(`${rotulo} copiado.`);
      window.setTimeout(() => setCopiado(false), 1500);
    } catch {
      toast.error(`Não foi possível copiar ${rotulo.toLowerCase()}.`);
    }
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void copiar();
      }}
      title={copiado ? `${rotulo} copiado` : `Copiar ${rotulo}`}
      aria-label={copiado ? `${rotulo} copiado` : `Copiar ${rotulo}`}
      className={cn(
        "inline-flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground transition-opacity hover:bg-muted hover:text-foreground focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40",
        sempreVisivel || copiado ? "opacity-100" : "opacity-0 group-hover:opacity-100",
        copiado && "text-success hover:text-success",
      )}
    >
      {copiado ? (
        <Check className="size-3" aria-hidden="true" />
      ) : (
        <Copy className="size-3" aria-hidden="true" />
      )}
    </button>
  );
}

function BadgeSlaFila({ dataCriacao, agoraMs }: { dataCriacao: string; agoraMs: number | null }) {
  if (agoraMs === null) return null;
  const criadaMs = new Date(dataCriacao).getTime();
  if (Number.isNaN(criadaMs)) return null;
  const min = Math.max(0, Math.floor((agoraMs - criadaMs) / 60_000));
  const texto = min < 60 ? `${min}m` : min < 1440 ? `${Math.floor(min / 60)}h${String(min % 60).padStart(2, "0")}` : `${Math.floor(min / 1440)}d`;
  const tom =
    min < 30
      ? "bg-success/12 text-success"
      : min <= 60
        ? "bg-warning/14 text-warning"
        : "bg-destructive/12 text-destructive";

  return (
    <span
      title={`Tempo na fila: ${texto}`}
      className={cn(
        "inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
        tom,
      )}
    >
      <Clock className="size-2.5" aria-hidden="true" />
      {texto}
    </span>
  );
}

function BotaoBiometriaLista({ slug, venda }: { slug: string; venda: VendaFilaAuditoria }) {
  const [estado, acao, pendente] = useActionState(consultarBiometriaBrPronto, ACAO_INICIAL);
  const aprovada = estado.ok
    ? estado.detalhe?.includes("APROVADA")
    : venda.biometria_aprovada;
  const rotulo = pendente
    ? "…"
    : aprovada === true
      ? "Bio ✓"
      : aprovada === false
        ? "Bio ✗"
        : "Bio ?";
  return (
    <form action={acao} className="inline">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="venda_id" value={venda.id} />
      <button
        type="submit"
        disabled={pendente}
        title={estado.detalhe || estado.erro || "Consultar biometria Br Pronto"}
        className={cn(
          "inline-flex h-7 items-center rounded-md px-2 text-xs font-medium whitespace-nowrap transition-opacity hover:opacity-85 disabled:opacity-50",
          aprovada === true
            ? "bg-success/12 text-success"
            : aprovada === false
              ? "bg-destructive/12 text-destructive"
              : "bg-muted text-muted-foreground",
        )}
      >
        {rotulo}
      </button>
    </form>
  );
}

type Props = {
  slug: string;
  itens: VendaFilaAuditoria[];
  contagem: ContagemStatus[];
  statusAtual?: string;
  total: number;
  periodoAtual?: string;
  onAbrirAjudaGc?: (vendaId: number) => void;
};

const PERIODOS = [
  { id: "", rotulo: "Todos" },
  { id: "hoje", rotulo: "Hoje" },
  { id: "ontem", rotulo: "Ontem" },
  { id: "7d", rotulo: "7 dias" },
] as const;

function periodoParaDatas(periodo: string): { dataInicio?: string; dataFim?: string } {
  if (periodo === "hoje") {
    const h = hojeIsoSaoPaulo(0);
    return { dataInicio: h, dataFim: h };
  }
  if (periodo === "ontem") {
    const o = hojeIsoSaoPaulo(-1);
    return { dataInicio: o, dataFim: o };
  }
  if (periodo === "7d") {
    return { dataInicio: hojeIsoSaoPaulo(-6), dataFim: hojeIsoSaoPaulo(0) };
  }
  return {};
}

export function ListaFilaAuditoria({
  slug,
  itens,
  contagem,
  statusAtual = "",
  total,
  periodoAtual = "",
  onAbrirAjudaGc,
}: Props) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [busca, setBusca] = useState("");
  const [agoraMs, setAgoraMs] = useState<number | null>(null);
  const pollingPausado = usePollingPausado();

  // Atualiza relógio de SLA apenas no cliente (evita mismatch de hidratação SSR).
  useEffect(() => {
    const atualizar = () => setAgoraMs(Date.now());
    const t0 = window.setTimeout(atualizar, 0);
    if (pollingPausado) {
      return () => window.clearTimeout(t0);
    }
    const id = window.setInterval(atualizar, 60_000);
    return () => {
      window.clearTimeout(t0);
      window.clearInterval(id);
    };
  }, [pollingPausado]);

  useRetomadaPolling(() => {
    setAgoraMs(Date.now());
  });

  const termo = semAcentos(busca.trim());
  const visiveis = itens.filter(
    (item) =>
      termo === "" ||
      semAcentos(
        `${item.id} ${item.cliente_nome_razao_social ?? ""} ${item.cliente_cpf_cnpj ?? ""} ${item.telefone1 ?? ""} ${item.plano_nome ?? ""} ${item.vendedor_nome ?? ""} ${item.ordem_servico ?? ""} ${item.auditor_atual_nome ?? ""}`,
      ).includes(termo),
  );

  function navegar(opts: { status?: string; periodo?: string }) {
    const params = new URLSearchParams();
    const status = opts.status !== undefined ? opts.status : statusAtual;
    const periodo = opts.periodo !== undefined ? opts.periodo : periodoAtual;
    if (status) params.set("status", status);
    if (periodo) params.set("periodo", periodo);
    const { dataInicio, dataFim } = periodoParaDatas(periodo);
    if (dataInicio) params.set("data_inicio", dataInicio);
    if (dataFim) params.set("data_fim", dataFim);
    const query = params.toString();
    startTransition(() => {
      router.push(`/t/${slug}/auditoria${query ? `?${query}` : ""}`);
    });
  }

  const rotuloPeriodo =
    PERIODOS.find((p) => p.id === periodoAtual)?.rotulo ?? "Todos";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* Barra de filtros compacta em 1 linha */}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-56 md:w-64">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="text"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar ID, cliente, CPF, O.S.…"
            aria-label="Buscar na fila de auditoria"
            className="h-8 pr-7 pl-8 text-xs"
          />
          {busca ? (
            <button
              type="button"
              aria-label="Limpar busca"
              onClick={() => setBusca("")}
              className="absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        {/* Chips compactos de Status com contagens reais */}
        <div
          className="flex flex-1 flex-wrap items-center gap-1"
          role="group"
          aria-label="Filtrar por status de tratamento"
        >
          <button
            type="button"
            disabled={pendente}
            onClick={() => navegar({ status: "" })}
            className={cn(
              "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-60",
              !statusAtual
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-card text-foreground hover:bg-muted",
            )}
          >
            <span>Todos</span>
            <span
              className={cn(
                "tabular-nums",
                !statusAtual ? "text-primary-foreground/85" : "text-muted-foreground",
              )}
            >
              {total.toLocaleString("pt-BR")}
            </span>
          </button>

          {contagem.map((chip) => {
            const id = chip.id == null ? "" : String(chip.id);
            const ativo = statusAtual === id && id !== "";
            return (
              <button
                key={`${chip.nome}-${id || "x"}`}
                type="button"
                disabled={pendente || !id}
                onClick={() => id && navegar({ status: id })}
                className={cn(
                  "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-60",
                  ativo
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-foreground hover:bg-muted",
                )}
              >
                <span>{chip.nome}</span>
                <span
                  className={cn(
                    "tabular-nums",
                    ativo ? "text-primary-foreground/85" : "text-muted-foreground",
                  )}
                >
                  {chip.qtd.toLocaleString("pt-BR")}
                </span>
              </button>
            );
          })}
        </div>

        {/* Dropdown Período (Radix UI) */}
        <div className="ml-auto shrink-0">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button type="button" tamanho="pequeno" variante="contorno" disabled={pendente}>
                <Calendar className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span>Período: {rotuloPeriodo}</span>
                <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-44">
              {PERIODOS.map((p) => (
                <DropdownMenuItem
                  key={p.id || "todos"}
                  onSelect={() => navegar({ periodo: p.id })}
                  className="justify-between"
                >
                  <span>{p.rotulo}</span>
                  {periodoAtual === p.id ? (
                    <Check className="size-3.5 text-primary" aria-hidden="true" />
                  ) : null}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {itens.length === 0 ? (
        <p className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhuma venda pendente na fila de auditoria.
        </p>
      ) : visiveis.length === 0 ? (
        <p className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum resultado para “{busca.trim()}”.
        </p>
      ) : (
        <>
          {/* Desktop (>= md): Tabela consolidada em 6 colunas (zero scroll horizontal em 1366px+) */}
          <AreaTabela className="hidden md:block">
            <TabelaOperacional className="min-w-0 table-fixed">
              <CabecalhoTabela>
                <tr className="text-left">
                  <Th className="w-[120px]">Venda</Th>
                  <Th className="w-[27%]">Cliente</Th>
                  <Th className="w-[22%]">Plano / Vendedor</Th>
                  <Th className="w-[20%]">Status / Auditor</Th>
                  <Th className="w-[82px]">Bio</Th>
                  <Th className="sticky top-0 right-0 z-20 w-[144px] border-l border-border/70 bg-card text-right shadow-[-6px_0_12px_-8px_rgb(15_23_42/0.12)] dark:shadow-[-6px_0_14px_-6px_rgb(2_6_23/0.65)]">
                    Ações
                  </Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {visiveis.map((venda) => {
                  const status = nomeStatusTratamento(venda);
                  const plano = venda.plano_nome || "—";
                  const vendedor = venda.vendedor_nome || "—";

                  return (
                    <LinhaTabela
                      key={venda.id}
                      className={cn(
                        "group transition-colors hover:bg-muted",
                        pendente && "opacity-70",
                      )}
                    >
                      {/* 1. Venda: #ID + data/hora compacta + SLA */}
                      <Td className="py-2">
                        <div className="flex items-center gap-1.5">
                          <Link
                            href={`/t/${slug}/auditoria/${venda.id}`}
                            className="font-semibold text-foreground tabular-nums hover:text-primary hover:underline"
                          >
                            #{venda.id}
                          </Link>
                          <BadgeSlaFila dataCriacao={venda.data_criacao} agoraMs={agoraMs} />
                        </div>
                        <span className="block text-[11px] text-muted-foreground tabular-nums">
                          {formatarDataHoraCompacta(venda.data_criacao)}
                        </span>
                      </Td>

                      {/* 2. Cliente: Nome + CPF/CNPJ copiável */}
                      <Td className="py-2">
                        <Link
                          href={`/t/${slug}/auditoria/${venda.id}`}
                          title={venda.cliente_nome_razao_social || undefined}
                          className="block truncate font-medium text-foreground hover:text-primary hover:underline"
                        >
                          {venda.cliente_nome_razao_social || "—"}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-1">
                          <span
                            className="truncate font-mono text-[11px] text-muted-foreground tabular-nums"
                            title={venda.cliente_cpf_cnpj || undefined}
                          >
                            {venda.cliente_cpf_cnpj || "—"}
                          </span>
                          {venda.cliente_cpf_cnpj ? (
                            <BotaoCopiar valor={venda.cliente_cpf_cnpj} rotulo="CPF/CNPJ" />
                          ) : null}
                        </div>
                      </Td>

                      {/* 3. Plano / Vendedor + Fixo/Portab. */}
                      <Td className="py-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="truncate text-[13px] font-medium text-foreground"
                            title={plano}
                          >
                            {plano}
                          </span>
                          {venda.tem_fixo ? (
                            <Badge tom={venda.tem_portabilidade_fixo ? "alerta" : "neutro"} className="px-1.5 py-0 text-[10px]">
                              <Phone className="size-2.5" aria-hidden="true" />
                              {venda.tem_portabilidade_fixo ? "Portab." : "Fixo"}
                            </Badge>
                          ) : null}
                        </div>
                        <span
                          className="block truncate text-[11px] text-muted-foreground"
                          title={vendedor}
                        >
                          {vendedor}
                        </span>
                      </Td>

                      {/* 4. Status / Auditor */}
                      <Td className="py-2">
                        <BadgeStatus>{status}</BadgeStatus>
                        {venda.auditor_atual_nome ? (
                          <span
                            className="mt-0.5 block truncate text-[11px] text-muted-foreground"
                            title={`Alocado para ${venda.auditor_atual_nome}`}
                          >
                            Auditor: {venda.auditor_atual_nome}
                          </span>
                        ) : null}
                      </Td>

                      {/* 5. Bio */}
                      <Td className="py-2">
                        <BotaoBiometriaLista slug={slug} venda={venda} />
                      </Td>

                      {/* 6. Ações sticky à direita */}
                      <Td className="sticky right-0 z-[5] border-l border-border/70 bg-card py-2 shadow-[-6px_0_12px_-8px_rgb(15_23_42/0.12)] transition-colors group-hover:bg-muted dark:shadow-[-6px_0_14px_-6px_rgb(2_6_23/0.65)]">
                        <div className="flex items-center justify-end gap-1">
                          <Button asChild tamanho="pequeno">
                            <Link href={`/t/${slug}/auditoria/${venda.id}`}>
                              {venda.auditor_atual_id ? "Continuar" : "Auditar"}
                            </Link>
                          </Button>
                          {onAbrirAjudaGc ? (
                            <button
                              type="button"
                              onClick={() => onAbrirAjudaGc(venda.id)}
                              title="Ajuda GC"
                              aria-label={`Ajuda GC da venda #${venda.id}`}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            >
                              <LifeBuoy className="size-3.5" aria-hidden="true" />
                            </button>
                          ) : (
                            <Link
                              href={`/t/${slug}/auditoria/${venda.id}?ajuda=1`}
                              title="Ajuda GC"
                              aria-label={`Ajuda GC da venda #${venda.id}`}
                              className="inline-flex size-8 items-center justify-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                            >
                              <LifeBuoy className="size-3.5" aria-hidden="true" />
                            </Link>
                          )}
                        </div>
                      </Td>
                    </LinhaTabela>
                  );
                })}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>

          {/* Mobile (< md): Cards operacionais compactos */}
          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
            {visiveis.map((venda) => {
              const status = nomeStatusTratamento(venda);
              return (
                <article
                  key={venda.id}
                  className={cn(
                    "flex flex-col gap-2 rounded-xl border border-border bg-card p-3",
                    pendente && "opacity-70",
                  )}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1.5">
                      <Link
                        href={`/t/${slug}/auditoria/${venda.id}`}
                        className="text-sm font-semibold text-foreground tabular-nums hover:underline"
                      >
                        #{venda.id}
                      </Link>
                      <BadgeSlaFila dataCriacao={venda.data_criacao} agoraMs={agoraMs} />
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatarDataHoraCompacta(venda.data_criacao)}
                      </span>
                    </div>
                    <BadgeStatus>{status}</BadgeStatus>
                  </div>

                  <div className="flex flex-col gap-1 text-xs">
                    <Link
                      href={`/t/${slug}/auditoria/${venda.id}`}
                      className="text-sm font-medium text-foreground hover:underline"
                    >
                      {venda.cliente_nome_razao_social || "—"}
                    </Link>
                    <div className="flex items-center gap-1 text-muted-foreground">
                      <span className="font-mono tabular-nums">{venda.cliente_cpf_cnpj || "—"}</span>
                      {venda.cliente_cpf_cnpj ? (
                        <BotaoCopiar
                          valor={venda.cliente_cpf_cnpj}
                          rotulo="CPF/CNPJ"
                          sempreVisivel
                        />
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/60 pt-1.5 text-muted-foreground">
                      <span className="font-medium text-foreground">
                        {venda.plano_nome || "—"}
                      </span>
                      <span>Vendedor: {venda.vendedor_nome || "—"}</span>
                      {venda.auditor_atual_nome ? (
                        <span>Auditor: {venda.auditor_atual_nome}</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 border-t border-border/60 pt-2">
                    <BotaoBiometriaLista slug={slug} venda={venda} />
                    <Button asChild tamanho="pequeno" className="ml-auto flex-1">
                      <Link href={`/t/${slug}/auditoria/${venda.id}`}>
                        {venda.auditor_atual_id ? "Continuar" : "Auditar"}
                      </Link>
                    </Button>
                    <Button asChild tamanho="pequeno" variante="contorno">
                      <Link href={`/t/${slug}/auditoria/${venda.id}?ajuda=1`}>Ajuda GC</Link>
                    </Button>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
