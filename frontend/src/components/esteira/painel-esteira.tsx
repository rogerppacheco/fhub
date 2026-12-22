"use client";

import {
  Bell,
  Bot,
  CalendarClock,
  Check,
  ChevronDown,
  Copy,
  Download,
  FastForward,
  FileSpreadsheet,
  LoaderCircle,
  MapPin,
  MessageSquare,
  Pencil,
  Phone,
  RefreshCw,
  Search,
  Settings2,
  SlidersHorizontal,
  X,
  XCircle,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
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
import {
  ModalAgendamento,
  ModalConfigEsteira,
  ModalConfirmarReagendarCliente,
  ModalEditarVendaEsteira,
  ModalInstalacao,
  ModalLembrete,
  ModalPendencia,
} from "@/components/esteira/modais-esteira";
import {
  PainelChurnTratamento,
  PainelGestaoAproveitamento,
  PainelTempoEsteira,
} from "@/components/esteira/paineis-auxiliares";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/campo";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  cancelarConsultaStatusPap,
  cancelarNio,
  iniciarConsultaStatusPap,
  iniciarNioMassa,
  nioUnitario,
  patchVendaEsteira,
  possoAntecipar,
  possoReagendar,
  reagendarClienteLote,
} from "@/lib/acoes-esteira";
import {
  ABAS_ESTEIRA,
  ACAO_ESTEIRA_INICIAL,
  classeSelectStatusEsteira,
  enderecoVenda,
  flowDaAba,
  formatarDataDiaMes,
  hojeIsoSaoPaulo,
  idStatusEsteira,
  nomeMotivo,
  nomeStatusEsteira,
  podeAcessarAbaEsteira,
  rotuloListaAgendamento,
  rotuloPeriodo,
  statusFiltroDaAba,
  tipoMotivo,
  type AbaEsteira,
  type ConfigEsteira,
  type ContadoresEsteira,
  type EstadoAcaoEsteira,
  type PermissoesAbasEsteira,
  type PreviaReagendarCliente,
  type VendaEsteira,
} from "@/lib/esteira-modelos";
import { cn } from "@/lib/utils";

type StatusOpcao = { id: number; nome: string };
type MotivoOpcao = { id: number; nome: string; tipo_pendencia?: string };

type AvisoOperacional = {
  tipo: "ok" | "erro";
  texto: string;
};

type Props = {
  slug: string;
  abaAtual: AbaEsteira;
  itens: VendaEsteira[];
  total?: number;
  page: number;
  pageSize: number;
  buscaAtual: string;
  turnoAtual: string;
  tipoPendenciaAtual: string;
  motivoPendenciaAtual: string;
  dataDiaAtual: string;
  mesAtual: string;
  statusLista: StatusOpcao[];
  motivos: MotivoOpcao[];
  contadores?: ContadoresEsteira | null;
  permissoesAbas: PermissoesAbasEsteira;
  config?: ConfigEsteira | null;
  gestaoDados?: Record<string, unknown> | null;
  churnDados?: Record<string, unknown> | null;
  tempoDados?: Record<string, unknown> | null;
};

export function PainelEsteira({
  slug,
  abaAtual,
  itens,
  total = 0,
  page,
  pageSize,
  buscaAtual,
  turnoAtual,
  tipoPendenciaAtual,
  motivoPendenciaAtual,
  dataDiaAtual,
  mesAtual,
  statusLista,
  motivos,
  contadores,
  permissoesAbas,
  config = null,
  gestaoDados = null,
  churnDados = null,
  tempoDados = null,
}: Props) {
  const router = useRouter();
  const [pendenteNav, startNav] = useTransition();
  const [acaoEmCurso, setAcaoEmCurso] = useState<string | null>(null);
  const [busca, setBusca] = useState(buscaAtual);
  const [wppAtivo, setWppAtivo] = useState(true);
  const [aviso, setAviso] = useState<AvisoOperacional | null>(null);
  const [copiadoChave, setCopiadoChave] = useState<string | null>(null);

  // Modais com modalKey crescente para sempre reiniciar useActionState limpo na reabertura
  const [modalKey, setModalKey] = useState(1);
  const [modalAg, setModalAg] = useState(false);
  const [modalInst, setModalInst] = useState(false);
  const [modalPend, setModalPend] = useState(false);
  const [modalEditar, setModalEditar] = useState(false);
  const [modalCfg, setModalCfg] = useState(false);
  const [modalLembrete, setModalLembrete] = useState(false);
  const [modalReagCli, setModalReagCli] = useState(false);
  const [previaReagCli, setPreviaReagCli] = useState<PreviaReagendarCliente | null>(null);
  const [vendaAlvo, setVendaAlvo] = useState<VendaEsteira | null>(null);
  const [statusAlvo, setStatusAlvo] = useState<number | "">("");

  // Forms ocultos montados FORA do DropdownMenu (Cuidado Técnico 3)
  const formPapRef = useRef<HTMLFormElement>(null);
  const formCancelPapRef = useRef<HTMLFormElement>(null);
  const formNioMassaRef = useRef<HTMLFormElement>(null);
  const formCancelNioRef = useRef<HTMLFormElement>(null);
  const formReagPreviaRef = useRef<HTMLFormElement>(null);

  const abas = useMemo(
    () => ABAS_ESTEIRA.filter((a) => podeAcessarAbaEsteira(a.valor, permissoesAbas)),
    [permissoesAbas],
  );

  const datasOpcoes = useMemo(() => {
    const mapa = contadores?.datas || {};
    return Object.entries(mapa).sort(([a], [b]) => a.localeCompare(b));
  }, [contadores?.datas]);

  const motivosContador = useMemo(
    () => contadores?.motivos_pendentes || [],
    [contadores?.motivos_pendentes],
  );

  const registrarResultado = useCallback((res: EstadoAcaoEsteira) => {
    if (res.erro) {
      setAviso({ tipo: "erro", texto: res.erro });
      return;
    }
    if (res.ok && res.detalhe) {
      setAviso({ tipo: "ok", texto: res.detalhe });
    }
  }, []);

  const aoSucessoModal = useCallback((msg: string) => {
    setAviso({ tipo: "ok", texto: msg });
  }, []);

  const navegar = useCallback(
    (opts: Record<string, string | number | undefined>) => {
      const params = new URLSearchParams();
      const proxAba = String(opts.aba ?? abaAtual);
      const mudouAba = opts.aba !== undefined && opts.aba !== abaAtual;
      if (proxAba !== "TODOS") params.set("aba", proxAba);

      const search = opts.search !== undefined ? String(opts.search) : busca;
      if (search.trim().length >= 2) params.set("search", search.trim());

      const turno = opts.turno !== undefined ? String(opts.turno) : mudouAba ? "" : turnoAtual;
      if (turno) params.set("turno", turno);

      const tipo =
        opts.tipo_pendencia !== undefined
          ? String(opts.tipo_pendencia)
          : mudouAba
            ? ""
            : tipoPendenciaAtual;
      if (tipo) params.set("tipo_pendencia", tipo);

      const motivo =
        opts.motivo_pendencia !== undefined
          ? String(opts.motivo_pendencia)
          : mudouAba
            ? ""
            : motivoPendenciaAtual;
      if (motivo) params.set("motivo_pendencia", motivo);

      const dia = opts.data_dia !== undefined ? String(opts.data_dia) : mudouAba ? "" : dataDiaAtual;
      if (dia) params.set("data_dia", dia);

      const mes = opts.mes !== undefined ? String(opts.mes) : mesAtual;
      if (mes) params.set("mes", mes);

      const p = opts.page !== undefined ? Number(opts.page) : page;
      if (p > 1) params.set("page", String(p));

      const ps = opts.page_size !== undefined ? Number(opts.page_size) : pageSize;
      if (ps !== 50) params.set("page_size", String(ps));

      const q = params.toString();
      startNav(() => router.push(`/t/${slug}/esteira${q ? `?${q}` : ""}`));
    },
    [
      abaAtual,
      busca,
      dataDiaAtual,
      mesAtual,
      motivoPendenciaAtual,
      page,
      pageSize,
      router,
      slug,
      tipoPendenciaAtual,
      turnoAtual,
    ],
  );

  async function copiarTexto(chave: string, valor: string) {
    if (!valor) return;
    try {
      await navigator.clipboard.writeText(valor);
      setCopiadoChave(chave);
      const rotulo = chave.startsWith("cpf")
        ? "CPF/CNPJ"
        : chave.startsWith("os")
          ? "O.S."
          : chave.startsWith("tel")
            ? "Telefone"
            : chave.startsWith("end")
              ? "Endereço"
              : "Texto";
      toast.success(`${rotulo} copiado.`);
      window.setTimeout(() => {
        setCopiadoChave((atual) => (atual === chave ? null : atual));
      }, 1500);
    } catch {
      toast.error("Não foi possível copiar para a área de transferência.");
    }
  }

  async function executarAcao(
    rotulo: string,
    fn: (prev: EstadoAcaoEsteira, fd: FormData) => Promise<EstadoAcaoEsteira>,
    fd: FormData,
  ) {
    setAcaoEmCurso(rotulo);
    try {
      const res = await fn(ACAO_ESTEIRA_INICIAL, fd);
      registrarResultado(res);
      return res;
    } catch {
      setAviso({ tipo: "erro", texto: "Falha inesperada ao executar a ação." });
      return null;
    } finally {
      setAcaoEmCurso(null);
    }
  }

  async function aoPedirPreviaReagendar(fd: FormData) {
    setAcaoEmCurso("reagendar_previa");
    try {
      const res = await reagendarClienteLote(ACAO_ESTEIRA_INICIAL, fd);
      if (res.erro) {
        setAviso({ tipo: "erro", texto: res.erro });
        return;
      }
      if (res.previa) {
        setPreviaReagCli(res.previa);
        setModalKey((k) => k + 1);
        setModalReagCli(true);
      }
    } catch {
      setAviso({ tipo: "erro", texto: "Não foi possível calcular a prévia do reagendamento." });
    } finally {
      setAcaoEmCurso(null);
    }
  }

  function aoMudarStatus(venda: VendaEsteira, statusId: string) {
    const idNum = Number(statusId);
    if (!idNum) return;
    const st = statusLista.find((s) => s.id === idNum);
    const nome = (st?.nome || "").toUpperCase();
    setVendaAlvo(venda);
    setStatusAlvo(idNum);
    setModalKey((k) => k + 1);

    if (nome.includes("AGENDADO")) {
      setModalAg(true);
      return;
    }
    if (nome.includes("INSTALADA")) {
      setModalInst(true);
      return;
    }
    if (nome.includes("PENDEN") || nome.includes("CANCEL")) {
      setModalPend(true);
      return;
    }

    const fd = new FormData();
    fd.set("slug", slug);
    fd.set("venda_id", String(venda.id));
    fd.set("status_esteira", statusId);
    fd.set("enviar_whatsapp", wppAtivo ? "true" : "false");
    void executarAcao(`status_${venda.id}`, patchVendaEsteira, fd);
  }

  function urlExportarFiltroAtual() {
    const qs = new URLSearchParams();
    qs.set("tipo", "excel");
    qs.set("flow", flowDaAba(abaAtual));
    const stFiltro = statusFiltroDaAba(abaAtual);
    if (stFiltro) qs.set("status", stFiltro);
    if (buscaAtual) qs.set("search", buscaAtual);
    if (turnoAtual) qs.set("periodo_agendamento", turnoAtual);
    if (tipoPendenciaAtual) qs.set("tipo_pendencia", tipoPendenciaAtual);
    if (motivoPendenciaAtual) qs.set("motivo_pendencia", motivoPendenciaAtual);
    if (dataDiaAtual) qs.set("data_agendamento_dia", dataDiaAtual);
    return `/t/${slug}/esteira/exportar?${qs}`;
  }

  const ehPainelAuxiliar =
    abaAtual === "GESTAO_APROVEITAMENTO" ||
    abaAtual === "CHURN_TRATAMENTO" ||
    abaAtual === "TEMPO_TRATAMENTO";

  const totalReal = total || itens.length;
  const totalPages = Math.max(1, Math.ceil(totalReal / pageSize));
  const inicioItem = totalReal === 0 ? 0 : (page - 1) * pageSize + 1;
  const fimItem = Math.min(totalReal, (page - 1) * pageSize + itens.length);

  const temFiltrosAtivos = Boolean(
    buscaAtual || turnoAtual || tipoPendenciaAtual || motivoPendenciaAtual || dataDiaAtual,
  );

  const statusFiltroAtual = statusFiltroDaAba(abaAtual) ?? "";
  const ocupadoGlobal = acaoEmCurso !== null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* Forms ocultos fora do DropdownMenu para requestSubmit() seguro */}
      {!ehPainelAuxiliar ? (
        <div className="hidden" aria-hidden="true">
          <form
            ref={formPapRef}
            action={(fd) => {
              void executarAcao("pap", iniciarConsultaStatusPap, fd);
            }}
          >
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="aba" value={abaAtual} />
            <input type="hidden" name="busca" value={buscaAtual} />
            <input type="hidden" name="data_agendamento_dia" value={dataDiaAtual} />
            <input type="hidden" name="periodo_agendamento" value={turnoAtual} />
            <input type="hidden" name="tipo_pendencia" value={tipoPendenciaAtual} />
            <input type="hidden" name="motivo_pendencia" value={motivoPendenciaAtual} />
          </form>
          <form
            ref={formCancelPapRef}
            action={(fd) => {
              void executarAcao("cancel_pap", cancelarConsultaStatusPap, fd);
            }}
          >
            <input type="hidden" name="slug" value={slug} />
          </form>
          <form
            ref={formNioMassaRef}
            action={(fd) => {
              void executarAcao("nio_massa", iniciarNioMassa, fd);
            }}
          >
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="aba" value={abaAtual} />
            <input type="hidden" name="busca" value={buscaAtual} />
            <input type="hidden" name="periodo_agendamento" value={turnoAtual} />
            <input type="hidden" name="tipo_pendencia" value={tipoPendenciaAtual} />
            <input type="hidden" name="motivo_pendencia" value={motivoPendenciaAtual} />
          </form>
          <form
            ref={formCancelNioRef}
            action={(fd) => {
              void executarAcao("cancel_nio", cancelarNio, fd);
            }}
          >
            <input type="hidden" name="slug" value={slug} />
          </form>
          <form
            ref={formReagPreviaRef}
            action={(fd) => {
              void aoPedirPreviaReagendar(fd);
            }}
          >
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="confirmar" value="false" />
            <input type="hidden" name="status" value={statusFiltroAtual} />
            <input type="hidden" name="search" value={buscaAtual} />
            <input type="hidden" name="periodo_agendamento" value={turnoAtual} />
            <input type="hidden" name="tipo_pendencia" value={tipoPendenciaAtual} />
            <input type="hidden" name="motivo_pendencia" value={motivoPendenciaAtual} />
            <input type="hidden" name="data_agendamento_dia" value={dataDiaAtual} />
          </form>
        </div>
      ) : null}

      {/* Cabeçalho único ultra-compacto: Título + Abas + Ações agrupadas */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-border pb-1.5">
        <h1 className="text-base font-semibold tracking-tight text-foreground">Esteira</h1>

        <nav
          className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto"
          aria-label="Abas da Esteira"
        >
          {abas.map((aba) => {
            const ativo = abaAtual === aba.valor;
            const contagem =
              aba.valor === "TODOS"
                ? contadores?.todos
                : aba.valor === "AGENDADO"
                  ? contadores?.agendados
                  : aba.valor === "PENDEN"
                    ? contadores?.pendentes
                    : undefined;
            return (
              <button
                key={aba.valor}
                type="button"
                disabled={pendenteNav}
                onClick={() => navegar({ aba: aba.valor, page: 1 })}
                className={cn(
                  "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors",
                  ativo
                    ? "bg-primary/10 text-primary dark:bg-primary/20"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <span>{aba.rotulo}</span>
                {contagem != null ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                      ativo
                        ? "bg-primary/15 text-primary"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {contagem}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {!ehPainelAuxiliar ? (
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <Button
              type="button"
              tamanho="pequeno"
              variante={wppAtivo ? "primario" : "contorno"}
              onClick={() => setWppAtivo((v) => !v)}
              title="Controla envio automático de WhatsApp nas mudanças de status e modais"
            >
              <MessageSquare className="size-3.5" aria-hidden="true" />
              WPP {wppAtivo ? "ON" : "OFF"}
            </Button>

            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              disabled={ocupadoGlobal}
              onClick={() => formPapRef.current?.requestSubmit()}
            >
              {acaoEmCurso === "pap" ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Search className="size-3.5" aria-hidden="true" />
              )}
              Consultar PAP
            </Button>

            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              className="px-2"
              title="Atualizar lista"
              aria-label="Atualizar lista"
              onClick={() => startNav(() => router.refresh())}
              disabled={pendenteNav}
            >
              <RefreshCw
                className={cn("size-3.5", pendenteNav && "animate-spin")}
                aria-hidden="true"
              />
            </Button>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" tamanho="pequeno" variante="contorno" disabled={ocupadoGlobal}>
                  <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                  Automações
                  <ChevronDown className="size-3.5 opacity-70" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem
                  onSelect={() => formCancelPapRef.current?.requestSubmit()}
                >
                  <XCircle className="size-4 text-muted-foreground" />
                  Cancelar consulta PAP
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => formNioMassaRef.current?.requestSubmit()}
                >
                  <Bot className="size-4 text-muted-foreground" />
                  Nio em massa (7029)
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => formCancelNioRef.current?.requestSubmit()}
                >
                  <XCircle className="size-4 text-muted-foreground" />
                  Cancelar Nio em massa
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => formReagPreviaRef.current?.requestSubmit()}
                >
                  <CalendarClock className="size-4 text-muted-foreground" />
                  Reagendar cliente (prévia…)
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() => {
                    setModalKey((k) => k + 1);
                    setModalLembrete(true);
                  }}
                >
                  <Bell className="size-4 text-muted-foreground" />
                  Enviar lembrete instalação…
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() => {
                    setModalKey((k) => k + 1);
                    setModalCfg(true);
                  }}
                >
                  <Settings2 className="size-4 text-muted-foreground" />
                  Config WPP BackOffice…
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" tamanho="pequeno" variante="contorno">
                  <Download className="size-3.5" aria-hidden="true" />
                  Exportar
                  <ChevronDown className="size-3.5 opacity-70" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem
                  onSelect={() => window.open(urlExportarFiltroAtual(), "_blank")}
                >
                  <FileSpreadsheet className="size-4 text-muted-foreground" />
                  Excel filtro atual
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() =>
                    window.open(`/t/${slug}/esteira/exportar?tipo=agendados_pendentes`, "_blank")
                  }
                >
                  <FileSpreadsheet className="size-4 text-muted-foreground" />
                  Excel Agendados + Pendentes
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={() =>
                    window.open(
                      `/t/${slug}/esteira/exportar?tipo=agendamentos&data=${hojeIsoSaoPaulo()}`,
                      "_blank",
                    )
                  }
                >
                  <FileSpreadsheet className="size-4 text-muted-foreground" />
                  Agendamentos do dia (SP)
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onSelect={() =>
                    window.open(`/t/${slug}/esteira/exportar?tipo=pend_indevidas`, "_blank")
                  }
                >
                  <FileSpreadsheet className="size-4 text-muted-foreground" />
                  Pendências indevidas
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ) : null}
      </header>

      {/* Banner de feedback WCAG AA para todas as ações */}
      {aviso ? (
        <div
          role="status"
          className={cn(
            "flex shrink-0 items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-xs font-medium",
            aviso.tipo === "ok"
              ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100"
              : "border-rose-300 bg-rose-50 text-rose-950 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-100",
          )}
        >
          <span>{aviso.texto}</span>
          <button
            type="button"
            onClick={() => setAviso(null)}
            className="rounded p-0.5 opacity-80 hover:opacity-100"
            aria-label="Fechar aviso"
          >
            <X className="size-3.5" />
          </button>
        </div>
      ) : null}

      {/* Barra de filtros em 1 linha compacta */}
      {!ehPainelAuxiliar ? (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="text"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") navegar({ search: busca, page: 1 });
                }}
                placeholder="CPF, nome ou O.S."
                className="h-8 pr-7 pl-8 text-xs"
                aria-label="Buscar por CPF, nome ou O.S."
              />
              {busca ? (
                <button
                  type="button"
                  onClick={() => {
                    setBusca("");
                    navegar({ search: "", page: 1 });
                  }}
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label="Limpar busca"
                >
                  <X className="size-3.5" />
                </button>
              ) : null}
            </div>

            <Button
              type="button"
              tamanho="pequeno"
              onClick={() => navegar({ search: busca, page: 1 })}
              disabled={pendenteNav}
            >
              Buscar
            </Button>

            {abaAtual === "AGENDADO" || abaAtual === "TODOS" ? (
              <>
                <div className="inline-flex rounded-md border border-border bg-card p-0.5">
                  {[
                    { valor: "", rotulo: "Turno" },
                    { valor: "MANHA", rotulo: "Manhã" },
                    { valor: "TARDE", rotulo: "Tarde" },
                  ].map((t) => (
                    <button
                      key={t.valor || "todos"}
                      type="button"
                      disabled={pendenteNav}
                      onClick={() => navegar({ turno: t.valor, page: 1 })}
                      className={cn(
                        "h-7 rounded px-2 text-xs font-medium transition-colors",
                        turnoAtual === t.valor
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t.rotulo}
                    </button>
                  ))}
                </div>

                {datasOpcoes.length > 0 ? (
                  <Select
                    className="h-8 w-auto min-w-[132px] text-xs"
                    value={dataDiaAtual}
                    disabled={pendenteNav}
                    onChange={(e) => navegar({ data_dia: e.target.value, page: 1 })}
                    aria-label="Filtrar por data de agendamento"
                  >
                    <option value="">Data: todas</option>
                    {datasOpcoes.map(([iso, qtd]) => (
                      <option key={iso} value={iso}>
                        {formatarDataDiaMes(iso)} ({qtd})
                      </option>
                    ))}
                  </Select>
                ) : null}
              </>
            ) : null}

            {abaAtual === "PENDEN" || abaAtual === "TODOS" ? (
              <>
                <div className="inline-flex rounded-md border border-border bg-card p-0.5">
                  {[
                    { valor: "", rotulo: "Tipo" },
                    { valor: "CLIENTE", rotulo: "Cliente" },
                    { valor: "TECNICA", rotulo: "Técnica" },
                  ].map((t) => (
                    <button
                      key={t.valor || "tp"}
                      type="button"
                      disabled={pendenteNav}
                      onClick={() => navegar({ tipo_pendencia: t.valor, page: 1 })}
                      className={cn(
                        "h-7 rounded px-2 text-xs font-medium transition-colors",
                        tipoPendenciaAtual === t.valor
                          ? "bg-primary text-primary-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {t.rotulo}
                    </button>
                  ))}
                </div>

                {motivosContador.length > 0 ? (
                  <Select
                    className="h-8 max-w-[220px] text-xs"
                    value={motivoPendenciaAtual}
                    disabled={pendenteNav}
                    onChange={(e) => navegar({ motivo_pendencia: e.target.value, page: 1 })}
                    aria-label="Filtrar por motivo de pendência"
                  >
                    <option value="">Motivo: todos</option>
                    {motivosContador.map((m) => (
                      <option key={m.id} value={String(m.id)}>
                        {m.nome} ({m.count})
                      </option>
                    ))}
                    {Number(contadores?.sem_motivo_pendentes ?? 0) > 0 ? (
                      <option value="SEM">
                        Sem motivo ({contadores?.sem_motivo_pendentes})
                      </option>
                    ) : null}
                  </Select>
                ) : null}
              </>
            ) : null}

            {temFiltrosAtivos ? (
              <Button
                type="button"
                tamanho="pequeno"
                variante="discreto"
                onClick={() => {
                  setBusca("");
                  navegar({
                    search: "",
                    turno: "",
                    tipo_pendencia: "",
                    motivo_pendencia: "",
                    data_dia: "",
                    page: 1,
                  });
                }}
              >
                <X className="size-3.5" aria-hidden="true" />
                Limpar
              </Button>
            ) : null}
          </div>

          {itens.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Nenhum pedido encontrado neste filtro.
            </div>
          ) : (
            <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card">
              {/* Desktop: tabela de alta densidade em 6 colunas (zero scroll horizontal em 1366px+) */}
              <AreaTabela className="hidden rounded-none border-0 md:block">
                <TabelaOperacional className="w-full min-w-0 table-fixed">
                  <CabecalhoTabela>
                    <tr>
                      <Th className="w-[122px]">Pedido / O.S.</Th>
                      <Th className="w-[24%]">Cliente</Th>
                      <Th className="w-[22%]">Agenda / Motivo</Th>
                      <Th className="w-[18%]">Plano / Vendedor</Th>
                      <Th className="w-[156px]">Status</Th>
                      <Th className="sticky top-0 right-0 z-20 w-[138px] border-l border-border/70 bg-muted/95 text-right backdrop-blur-xs dark:shadow-[-6px_0_14px_-6px_rgb(2_6_23/0.65)]">
                        Ações
                      </Th>
                    </tr>
                  </CabecalhoTabela>
                  <tbody>
                    {itens.map((venda) => {
                      const esteiraNome = nomeStatusEsteira(venda);
                      const esteiraUpper = esteiraNome.toUpperCase();
                      const motivoTxt = nomeMotivo(venda);
                      const tipo = tipoMotivo(venda).toUpperCase();
                      const cpfDigitos = (venda.cliente_cpf_cnpj || "").replace(/\D/g, "");
                      const podeNio =
                        esteiraUpper.includes("PENDEN") &&
                        motivoTxt.includes("7029") &&
                        tipo.includes("CLIENTE") &&
                        cpfDigitos.length === 11;
                      const listaAg = rotuloListaAgendamento(venda);
                      const endTexto = enderecoVenda(venda);
                      const ocupadoLinha = acaoEmCurso === `status_${venda.id}`;

                      return (
                        <LinhaTabela
                          key={venda.id}
                          className={cn("group", (pendenteNav || ocupadoLinha) && "opacity-70")}
                        >
                          {/* 1. Pedido / O.S. */}
                          <Td className="py-1.5 align-middle">
                            <div className="text-xs font-semibold tabular-nums text-foreground">
                              #{venda.id}
                            </div>
                            {venda.ordem_servico ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void copiarTexto(`os_${venda.id}`, String(venda.ordem_servico))
                                }
                                title="Copiar O.S."
                                className="group/copy mt-0.5 inline-flex max-w-full items-center gap-1 font-mono text-[11px] tabular-nums text-muted-foreground hover:text-foreground"
                              >
                                <span className="truncate">{venda.ordem_servico}</span>
                                {copiadoChave === `os_${venda.id}` ? (
                                  <Check className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-70 group-hover/copy:opacity-100" />
                                )}
                              </button>
                            ) : (
                              <div className="text-[11px] text-muted-foreground">—</div>
                            )}
                          </Td>

                          {/* 2. Cliente */}
                          <Td className="py-1.5 align-middle">
                            <div
                              className="truncate text-xs font-medium text-foreground"
                              title={venda.cliente_nome_razao_social || ""}
                            >
                              {venda.cliente_nome_razao_social || "—"}
                            </div>
                            {venda.cliente_cpf_cnpj ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void copiarTexto(`cpf_${venda.id}`, String(venda.cliente_cpf_cnpj))
                                }
                                title="Copiar CPF/CNPJ"
                                className="group/copy mt-0.5 inline-flex items-center gap-1 font-mono text-[11px] tabular-nums text-muted-foreground hover:text-foreground"
                              >
                                <span>{venda.cliente_cpf_cnpj}</span>
                                {copiadoChave === `cpf_${venda.id}` ? (
                                  <Check className="size-3 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                ) : (
                                  <Copy className="size-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-70 group-hover/copy:opacity-100" />
                                )}
                              </button>
                            ) : (
                              <div className="text-[11px] text-muted-foreground">—</div>
                            )}
                          </Td>

                          {/* 3. Agenda / Motivo */}
                          <Td className="py-1.5 align-middle">
                            <div className="flex flex-wrap items-center gap-1 text-xs">
                              <span className="font-medium tabular-nums">
                                {formatarDataDiaMes(venda.data_agendamento)}
                              </span>
                              {venda.periodo_agendamento ? (
                                <span className="text-muted-foreground">
                                  · {rotuloPeriodo(venda.periodo_agendamento)}
                                </span>
                              ) : null}
                              {listaAg !== "—" ? (
                                <BadgeStatus
                                  tom={
                                    listaAg === "Ciente"
                                      ? "positivo"
                                      : listaAg.startsWith("Reag")
                                        ? "alerta"
                                        : "neutro"
                                  }
                                >
                                  {listaAg}
                                </BadgeStatus>
                              ) : null}
                            </div>
                            {motivoTxt && motivoTxt !== "—" ? (
                              <div className="mt-0.5 flex items-center gap-1">
                                <span
                                  className={cn(
                                    "inline-block max-w-full truncate rounded px-1.5 py-0.5 text-[11px] font-medium",
                                    tipo.includes("CLIENTE")
                                      ? "bg-amber-100 text-amber-950 dark:bg-amber-950/70 dark:text-amber-200"
                                      : "bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200",
                                  )}
                                  title={`${tipo ? `${tipo}: ` : ""}${motivoTxt}`}
                                >
                                  {tipo ? `${tipo === "CLIENTE" ? "CLI" : "TEC"} · ` : ""}
                                  {motivoTxt}
                                </span>
                              </div>
                            ) : null}
                          </Td>

                          {/* 4. Plano / Vendedor */}
                          <Td className="py-1.5 align-middle">
                            <div
                              className="truncate text-xs font-medium text-foreground"
                              title={venda.plano_nome || ""}
                            >
                              {venda.plano_nome || "—"}
                            </div>
                            <div
                              className="mt-0.5 truncate text-[11px] text-muted-foreground"
                              title={venda.vendedor_nome || ""}
                            >
                              {venda.vendedor_nome || "—"}
                            </div>
                          </Td>

                          {/* 5. Status inline limpo (controlado pelo valor real da venda — Cuidado Técnico 4) */}
                          <Td className="py-1.5 align-middle">
                            <Select
                              className={cn(
                                "h-7 w-full text-xs font-medium",
                                classeSelectStatusEsteira(esteiraNome),
                              )}
                              value={String(idStatusEsteira(venda) || "")}
                              disabled={ocupadoGlobal}
                              onChange={(e) => aoMudarStatus(venda, e.target.value)}
                              aria-label={`Status venda ${venda.id}`}
                            >
                              {statusLista.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.nome}
                                </option>
                              ))}
                            </Select>
                          </Td>

                          {/* 6. Ações sticky à direita */}
                          <Td className="sticky right-0 z-[5] border-l border-border/70 bg-card py-1.5 text-right align-middle group-hover:bg-muted dark:shadow-[-6px_0_14px_-6px_rgb(2_6_23/0.65)]">
                            <div className="inline-flex items-center justify-end gap-0.5">
                              <Button
                                type="button"
                                tamanho="pequeno"
                                variante="discreto"
                                className="size-7 px-0"
                                title="Editar venda"
                                aria-label={`Editar venda #${venda.id}`}
                                onClick={() => {
                                  setVendaAlvo(venda);
                                  setModalKey((k) => k + 1);
                                  setModalEditar(true);
                                }}
                              >
                                <Pencil className="size-3.5" />
                              </Button>

                              {esteiraUpper.includes("AGENDADO") ? (
                                <Button
                                  type="button"
                                  tamanho="pequeno"
                                  variante="discreto"
                                  className="size-7 px-0"
                                  title="Perguntar ao vendedor se pode antecipar"
                                  aria-label={`Posso antecipar venda #${venda.id}`}
                                  disabled={ocupadoGlobal}
                                  onClick={() => {
                                    const fd = new FormData();
                                    fd.set("slug", slug);
                                    fd.set("venda_id", String(venda.id));
                                    void executarAcao(`ant_${venda.id}`, possoAntecipar, fd);
                                  }}
                                >
                                  {acaoEmCurso === `ant_${venda.id}` ? (
                                    <LoaderCircle className="size-3.5 animate-spin" />
                                  ) : (
                                    <FastForward className="size-3.5" />
                                  )}
                                </Button>
                              ) : null}

                              {esteiraUpper.includes("PENDEN") ? (
                                <Button
                                  type="button"
                                  tamanho="pequeno"
                                  variante="discreto"
                                  className="size-7 px-0"
                                  title="Enviar fluxo Posso reagendar ao consultor"
                                  aria-label={`Posso reagendar venda #${venda.id}`}
                                  disabled={ocupadoGlobal}
                                  onClick={() => {
                                    const fd = new FormData();
                                    fd.set("slug", slug);
                                    fd.set("venda_id", String(venda.id));
                                    void executarAcao(`reag_${venda.id}`, possoReagendar, fd);
                                  }}
                                >
                                  {acaoEmCurso === `reag_${venda.id}` ? (
                                    <LoaderCircle className="size-3.5 animate-spin" />
                                  ) : (
                                    <CalendarClock className="size-3.5" />
                                  )}
                                </Button>
                              ) : null}

                              {podeNio ? (
                                <Button
                                  type="button"
                                  tamanho="pequeno"
                                  variante="discreto"
                                  className="size-7 px-0 text-primary"
                                  title="Disparar reagendamento automático Nio (7029)"
                                  aria-label={`Reagendamento Nio venda #${venda.id}`}
                                  disabled={ocupadoGlobal}
                                  onClick={() => {
                                    const fd = new FormData();
                                    fd.set("slug", slug);
                                    fd.set("venda_id", String(venda.id));
                                    void executarAcao(`nio_${venda.id}`, nioUnitario, fd);
                                  }}
                                >
                                  {acaoEmCurso === `nio_${venda.id}` ? (
                                    <LoaderCircle className="size-3.5 animate-spin" />
                                  ) : (
                                    <Bot className="size-3.5" />
                                  )}
                                </Button>
                              ) : null}

                              {venda.telefone1 ? (
                                <Button
                                  type="button"
                                  tamanho="pequeno"
                                  variante="discreto"
                                  className="size-7 px-0"
                                  title={`Copiar telefone: ${venda.telefone1}`}
                                  aria-label={`Copiar telefone da venda #${venda.id}`}
                                  onClick={() =>
                                    void copiarTexto(`tel_${venda.id}`, String(venda.telefone1))
                                  }
                                >
                                  {copiadoChave === `tel_${venda.id}` ? (
                                    <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <Phone className="size-3.5" />
                                  )}
                                </Button>
                              ) : null}

                              {endTexto ? (
                                <Button
                                  type="button"
                                  tamanho="pequeno"
                                  variante="discreto"
                                  className="size-7 px-0"
                                  title={`Copiar endereço: ${endTexto}`}
                                  aria-label={`Copiar endereço da venda #${venda.id}`}
                                  onClick={() => void copiarTexto(`end_${venda.id}`, endTexto)}
                                >
                                  {copiadoChave === `end_${venda.id}` ? (
                                    <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                                  ) : (
                                    <MapPin className="size-3.5" />
                                  )}
                                </Button>
                              ) : null}
                            </div>
                          </Td>
                        </LinhaTabela>
                      );
                    })}
                  </tbody>
                </TabelaOperacional>
              </AreaTabela>

              {/* Mobile (< md): Cards operacionais compactos */}
              <div className="min-h-0 flex-1 divide-y divide-border overflow-y-auto md:hidden">
                {itens.map((venda) => {
                  const esteiraNome = nomeStatusEsteira(venda);
                  const esteiraUpper = esteiraNome.toUpperCase();
                  const motivoTxt = nomeMotivo(venda);
                  const tipo = tipoMotivo(venda).toUpperCase();
                  const endTexto = enderecoVenda(venda);

                  return (
                    <div key={venda.id} className="flex flex-col gap-2 p-3 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-semibold text-foreground">
                            #{venda.id} · {venda.cliente_nome_razao_social || "—"}
                          </div>
                          <div className="mt-0.5 font-mono text-[11px] text-muted-foreground tabular-nums">
                            O.S. {venda.ordem_servico || "—"} · {venda.cliente_cpf_cnpj || "—"}
                          </div>
                        </div>
                        <span className="shrink-0 font-medium tabular-nums text-muted-foreground">
                          {formatarDataDiaMes(venda.data_agendamento)}
                          {venda.periodo_agendamento
                            ? ` · ${rotuloPeriodo(venda.periodo_agendamento)}`
                            : ""}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                        <span>{venda.plano_nome || "—"}</span>
                        <span>·</span>
                        <span>{venda.vendedor_nome || "—"}</span>
                        {motivoTxt && motivoTxt !== "—" ? (
                          <BadgeStatus tom="alerta">
                            {tipo ? `${tipo}: ` : ""}
                            {motivoTxt}
                          </BadgeStatus>
                        ) : null}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Select
                          className={cn(
                            "h-8 flex-1 text-xs font-medium",
                            classeSelectStatusEsteira(esteiraNome),
                          )}
                          value={String(idStatusEsteira(venda) || "")}
                          disabled={ocupadoGlobal}
                          onChange={(e) => aoMudarStatus(venda, e.target.value)}
                          aria-label={`Status venda ${venda.id}`}
                        >
                          {statusLista.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.nome}
                            </option>
                          ))}
                        </Select>
                        <Button
                          type="button"
                          tamanho="pequeno"
                          variante="contorno"
                          onClick={() => {
                            setVendaAlvo(venda);
                            setModalKey((k) => k + 1);
                            setModalEditar(true);
                          }}
                        >
                          Editar
                        </Button>
                        {esteiraUpper.includes("AGENDADO") ? (
                          <Button
                            type="button"
                            tamanho="pequeno"
                            variante="contorno"
                            disabled={ocupadoGlobal}
                            onClick={() => {
                              const fd = new FormData();
                              fd.set("slug", slug);
                              fd.set("venda_id", String(venda.id));
                              void executarAcao(`ant_${venda.id}`, possoAntecipar, fd);
                            }}
                          >
                            Antec.
                          </Button>
                        ) : null}
                        {venda.telefone1 ? (
                          <Button
                            type="button"
                            tamanho="pequeno"
                            variante="discreto"
                            className="size-8 px-0"
                            aria-label="Copiar telefone"
                            onClick={() =>
                              void copiarTexto(`tel_${venda.id}`, String(venda.telefone1))
                            }
                          >
                            {copiadoChave === `tel_${venda.id}` ? (
                              <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <Phone className="size-3.5" />
                            )}
                          </Button>
                        ) : null}
                        {endTexto ? (
                          <Button
                            type="button"
                            tamanho="pequeno"
                            variante="discreto"
                            className="size-8 px-0"
                            aria-label="Copiar endereço"
                            onClick={() => void copiarTexto(`end_${venda.id}`, endTexto)}
                          >
                            {copiadoChave === `end_${venda.id}` ? (
                              <Check className="size-3.5 text-emerald-600 dark:text-emerald-400" />
                            ) : (
                              <MapPin className="size-3.5" />
                            )}
                          </Button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Rodapé de paginação compacto (50/100/200 — Cuidado Técnico 3) */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-1.5 text-xs">
                <span className="tabular-nums text-muted-foreground">
                  Mostrando {inicioItem}–{fimItem} de {totalReal} pedidos · Página {page} de{" "}
                  {totalPages}
                </span>

                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    className="h-7 px-2"
                    disabled={page <= 1 || pendenteNav}
                    onClick={() => navegar({ page: 1 })}
                    aria-label="Primeira página"
                  >
                    «
                  </Button>
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    className="h-7 px-2"
                    disabled={page <= 1 || pendenteNav}
                    onClick={() => navegar({ page: page - 1 })}
                    aria-label="Página anterior"
                  >
                    ‹
                  </Button>
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    className="h-7 px-2"
                    disabled={page >= totalPages || pendenteNav}
                    onClick={() => navegar({ page: page + 1 })}
                    aria-label="Próxima página"
                  >
                    ›
                  </Button>
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    className="h-7 px-2"
                    disabled={page >= totalPages || pendenteNav}
                    onClick={() => navegar({ page: totalPages })}
                    aria-label="Última página"
                  >
                    »
                  </Button>
                  <Select
                    className="ml-1 h-7 w-24 text-xs"
                    value={String(pageSize)}
                    onChange={(e) => navegar({ page_size: Number(e.target.value), page: 1 })}
                    aria-label="Itens por página"
                  >
                    {[50, 100, 200].map((n) => (
                      <option key={n} value={n}>
                        {n}/pág
                      </option>
                    ))}
                  </Select>
                </div>
              </div>
            </div>
          )}
        </>
      ) : null}

      {/* Abas auxiliares */}
      {abaAtual === "GESTAO_APROVEITAMENTO" && gestaoDados ? (
        <PainelGestaoAproveitamento
          dados={gestaoDados}
          mesAtual={mesAtual}
          onNavegar={navegar}
        />
      ) : null}
      {abaAtual === "CHURN_TRATAMENTO" && churnDados ? (
        <PainelChurnTratamento
          dados={churnDados}
          buscaAtual={buscaAtual}
          mesAtual={mesAtual}
          onNavegar={navegar}
        />
      ) : null}
      {abaAtual === "TEMPO_TRATAMENTO" && tempoDados ? (
        <PainelTempoEsteira
          dados={tempoDados}
          dataDiaAtual={dataDiaAtual}
          onNavegar={navegar}
        />
      ) : null}
      {ehPainelAuxiliar && !gestaoDados && !churnDados && !tempoDados ? (
        <p className="text-sm text-muted-foreground">
          Sem dados para esta aba ou sem permissão.
        </p>
      ) : null}

      {/* Modais com reset limpo por modalKey e propagação de wppAtivo */}
      <ModalAgendamento
        slug={slug}
        aberto={modalAg}
        onFechar={() => setModalAg(false)}
        onSucesso={aoSucessoModal}
        venda={vendaAlvo}
        statusId={statusAlvo}
        wppAtivo={wppAtivo}
        modalKey={modalKey}
      />
      <ModalInstalacao
        slug={slug}
        aberto={modalInst}
        onFechar={() => setModalInst(false)}
        onSucesso={aoSucessoModal}
        venda={vendaAlvo}
        statusId={statusAlvo}
        wppAtivo={wppAtivo}
        modalKey={modalKey}
      />
      <ModalPendencia
        slug={slug}
        aberto={modalPend}
        onFechar={() => setModalPend(false)}
        onSucesso={aoSucessoModal}
        venda={vendaAlvo}
        statusId={statusAlvo}
        motivos={motivos}
        wppAtivo={wppAtivo}
        modalKey={modalKey}
      />
      <ModalEditarVendaEsteira
        slug={slug}
        aberto={modalEditar}
        onFechar={() => setModalEditar(false)}
        onSucesso={aoSucessoModal}
        venda={vendaAlvo}
        statusLista={statusLista}
        motivos={motivos}
        wppAtivo={wppAtivo}
        modalKey={modalKey}
      />
      <ModalConfigEsteira
        slug={slug}
        aberto={modalCfg}
        onFechar={() => setModalCfg(false)}
        onSucesso={aoSucessoModal}
        config={config}
        modalKey={modalKey}
      />
      <ModalLembrete
        slug={slug}
        aberto={modalLembrete}
        onFechar={() => setModalLembrete(false)}
        onSucesso={aoSucessoModal}
        modalKey={modalKey}
      />
      <ModalConfirmarReagendarCliente
        slug={slug}
        aberto={modalReagCli}
        onFechar={() => setModalReagCli(false)}
        onSucesso={aoSucessoModal}
        previa={previaReagCli}
        filtros={{
          status: statusFiltroAtual,
          search: buscaAtual,
          periodo_agendamento: turnoAtual,
          tipo_pendencia: tipoPendenciaAtual,
          motivo_pendencia: motivoPendenciaAtual,
          data_agendamento_dia: dataDiaAtual,
        }}
        modalKey={modalKey}
      />
    </div>
  );
}
