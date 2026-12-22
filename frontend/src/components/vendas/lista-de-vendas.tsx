"use client";

import {
  AlertTriangle,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileSpreadsheet,
  LoaderCircle,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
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
import { ModalBoasVindas } from "@/components/vendas/modal-boas-vindas";
import { ModalReemissao } from "@/components/vendas/modal-reemissao";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import {
  classificarMeiHistorico,
  corrigirRazaoSocialCnpj,
  excluirVenda,
  reenviarWhatsappAprovacao,
} from "@/lib/acoes-vendas";
import {
  ABAS_VENDAS,
  ACAO_VENDA_INICIAL,
  PILLS_ESTEIRA,
  formatarDataHoraCompacta,
  formatarDiaMes,
  nomeDoPlano,
  nomeDoStatusEsteira,
  nomeDoStatusTratamento,
  periodoMesAtualSP,
  rotuloPeriodo,
  type AbaVendas,
  type ContagensStatusVendas,
  type PillEsteira,
  type VendaResumo,
} from "@/lib/vendas-modelos";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  itens: VendaResumo[];
  total?: number;
  pagina?: number;
  tamanhoPagina?: number;
  temAnterior?: boolean;
  temProxima?: boolean;
  contagensStatus?: ContagensStatusVendas;
  podeVerEquipe?: boolean;
  podeCriar: boolean;
  abaAtual: AbaVendas;
  statusAtual: PillEsteira | string;
  buscaAtual?: string;
  dataInicio?: string;
  dataFim?: string;
  periodoTodos?: boolean;
  podeExportar?: boolean;
  podeMei?: boolean;
  children?: ReactNode;
};

const CONTAGENS_VAZIAS: ContagensStatusVendas = {
  "": 0,
  PENDENC: 0,
  AGENDADO: 0,
  INSTALADA: 0,
  CANCELAD: 0,
};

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

export function ListaDeVendas({
  slug,
  itens,
  total = itens.length,
  pagina = 1,
  tamanhoPagina = 50,
  temAnterior = false,
  temProxima = false,
  contagensStatus = CONTAGENS_VAZIAS,
  podeVerEquipe = false,
  podeCriar,
  abaAtual,
  statusAtual,
  buscaAtual = "",
  dataInicio = "",
  dataFim = "",
  periodoTodos = false,
  podeExportar = false,
  podeMei = false,
  children,
}: Props) {
  const router = useRouter();
  const [pendente, startTransition] = useTransition();
  const [buscaLocal, setBuscaLocal] = useState(buscaAtual);
  const [prevBuscaAtual, setPrevBuscaAtual] = useState(buscaAtual);
  const [di, setDi] = useState(dataInicio);
  const [df, setDf] = useState(dataFim);
  const [prevPeriodo, setPrevPeriodo] = useState(`${dataInicio}|${dataFim}`);
  const [menuAcoesAberto, setMenuAcoesAberto] = useState(false);
  const [popoverFiltrosAberto, setPopoverFiltrosAberto] = useState(false);
  const [reemissaoId, setReemissaoId] = useState<number | null>(null);
  const [vendaParaExcluir, setVendaParaExcluir] = useState<number | null>(null);
  const [boasVindas, setBoasVindas] = useState(false);

  const menuAcoesRef = useRef<HTMLDivElement>(null);
  const popoverFiltrosRef = useRef<HTMLDivElement>(null);
  const formMeiRef = useRef<HTMLFormElement>(null);
  const formRazaoRef = useRef<HTMLFormElement>(null);

  const [estExcluir, setEstExcluir] = useState(ACAO_VENDA_INICIAL);
  const [pendExcluir, startExcluir] = useTransition();
  const [estWpp, acaoWpp, pendWpp] = useActionState(reenviarWhatsappAprovacao, ACAO_VENDA_INICIAL);
  const [estMei, acaoMei, pendMei] = useActionState(classificarMeiHistorico, ACAO_VENDA_INICIAL);

  function confirmarExclusaoVenda() {
    const id = vendaParaExcluir;
    if (!id) return;
    startExcluir(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("venda_id", String(id));
      const res = await excluirVenda(ACAO_VENDA_INICIAL, fd);
      setEstExcluir(res);
      setVendaParaExcluir(null);
      if (res.ok) {
        toast.success(res.detalhe || `Venda #${id} excluída.`);
      } else if (res.erro) {
        toast.error(res.erro);
      }
    });
  }
  const [estRazao, acaoRazao, pendRazao] = useActionState(corrigirRazaoSocialCnpj, ACAO_VENDA_INICIAL);

  if (buscaAtual !== prevBuscaAtual) {
    setPrevBuscaAtual(buscaAtual);
    setBuscaLocal(buscaAtual);
  }

  const periodoAtualChave = `${dataInicio}|${dataFim}`;
  if (periodoAtualChave !== prevPeriodo) {
    setPrevPeriodo(periodoAtualChave);
    setDi(dataInicio);
    setDf(dataFim);
  }

  const [dispensadoRef, setDispensadoRef] = useState<{
    excluir: typeof estExcluir;
    wpp: typeof estWpp;
    mei: typeof estMei;
    razao: typeof estRazao;
  } | null>(null);

  const bannerDispensado =
    dispensadoRef !== null &&
    dispensadoRef.excluir === estExcluir &&
    dispensadoRef.wpp === estWpp &&
    dispensadoRef.mei === estMei &&
    dispensadoRef.razao === estRazao;

  // Fecha dropdown "Mais ações" e popover "Filtros" ao clicar fora ou pressionar Escape.
  useEffect(() => {
    if (!menuAcoesAberto && !popoverFiltrosAberto) return;

    function aoClicarFora(e: MouseEvent) {
      const alvo = e.target as Node | null;
      if (menuAcoesAberto && menuAcoesRef.current && alvo && !menuAcoesRef.current.contains(alvo)) {
        setMenuAcoesAberto(false);
      }
      if (
        popoverFiltrosAberto &&
        popoverFiltrosRef.current &&
        alvo &&
        !popoverFiltrosRef.current.contains(alvo)
      ) {
        setPopoverFiltrosAberto(false);
      }
    }

    function aoTeclar(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setMenuAcoesAberto(false);
        setPopoverFiltrosAberto(false);
      }
    }

    document.addEventListener("mousedown", aoClicarFora);
    document.addEventListener("keydown", aoTeclar);
    return () => {
      document.removeEventListener("mousedown", aoClicarFora);
      document.removeEventListener("keydown", aoTeclar);
    };
  }, [menuAcoesAberto, popoverFiltrosAberto]);

  const abasVisiveis = podeVerEquipe
    ? ABAS_VENDAS
    : ABAS_VENDAS.filter((a) => a.valor !== "equipe");

  const mesPadrao = periodoMesAtualSP();
  const ehMesPadrao =
    !periodoTodos && di === mesPadrao.dataInicio && df === mesPadrao.dataFim;

  function navegar(opts: {
    aba?: AbaVendas;
    status?: string;
    search?: string;
    data_inicio?: string;
    data_fim?: string;
    periodoTodos?: boolean;
    page?: number;
  }) {
    const params = new URLSearchParams();
    const aba = opts.aba ?? abaAtual;
    const abaDefault: AbaVendas = podeVerEquipe ? "equipe" : "minhas";
    if (aba !== abaDefault) params.set("aba", aba);

    if (aba !== "dashboard") {
      const status = opts.status !== undefined ? opts.status : statusAtual;
      if (status) params.set("status", status);

      const search = opts.search !== undefined ? opts.search : buscaLocal;
      if (search.trim().length >= 2) params.set("search", search.trim());

      const usarTodos =
        opts.periodoTodos !== undefined ? opts.periodoTodos : periodoTodos;
      if (usarTodos) {
        params.set("periodo", "todos");
      } else {
        const ini = opts.data_inicio !== undefined ? opts.data_inicio : di;
        const fim = opts.data_fim !== undefined ? opts.data_fim : df;
        if (ini) params.set("data_inicio", ini);
        if (fim) params.set("data_fim", fim);
      }

      const nextPage = opts.page ?? 1;
      if (nextPage > 1) params.set("page", String(nextPage));
    }

    const q = params.toString();
    startTransition(() => {
      router.push(`/t/${slug}/vendas${q ? `?${q}` : ""}`);
    });
  }

  function exportar(baseCompleta = false) {
    const params = new URLSearchParams({
      view: abaAtual === "equipe" ? "geral" : "minhas_vendas",
    });
    if (statusAtual) params.set("status", statusAtual);
    if (buscaLocal.trim().length >= 2) params.set("search", buscaLocal.trim());
    if (periodoTodos) {
      params.set("periodo", "todos");
    } else {
      if (di) params.set("data_inicio", di);
      if (df) params.set("data_fim", df);
    }
    if (baseCompleta) params.set("base_completa", "1");
    window.open(`/t/${slug}/vendas/exportar?${params}`, "_blank");
  }

  const totalPaginas = Math.max(1, Math.ceil(total / Math.max(1, tamanhoPagina)));
  const inicioItem = total === 0 ? 0 : (pagina - 1) * tamanhoPagina + 1;
  const fimItem = total === 0 ? 0 : Math.min(total, inicioItem + itens.length - 1);

  const filtrosAtivos =
    (statusAtual ? 1 : 0) +
    (buscaAtual.trim().length >= 2 ? 1 : 0) +
    (!ehMesPadrao ? 1 : 0);

  const rotuloPeriodoAtivo = periodoTodos
    ? "Base completa"
    : di && df
      ? `${formatarDiaMes(di)} a ${formatarDiaMes(df)}`
      : di
        ? `A partir de ${formatarDiaMes(di)}`
        : df
          ? `Até ${formatarDiaMes(df)}`
          : "Período";

  const executandoFerramenta = pendMei || pendRazao;
  const erroAcao = estExcluir.erro || estWpp.erro || estMei.erro || estRazao.erro;
  const sucessoAcao =
    estExcluir.ok || estWpp.ok || estMei.ok || estRazao.ok
      ? estExcluir.detalhe || estWpp.detalhe || estMei.detalhe || estRazao.detalhe || "Ação concluída."
      : "";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* Forms das ferramentas secundárias fora do dropdown para nunca cancelar submit ao fechar menu */}
      {podeMei ? (
        <div className="hidden" aria-hidden="true">
          <form ref={formMeiRef} action={acaoMei}>
            <input type="hidden" name="slug" value={slug} />
          </form>
          <form ref={formRazaoRef} action={acaoRazao}>
            <input type="hidden" name="slug" value={slug} />
          </form>
        </div>
      ) : null}

      {/* Faixa 1: Cabeçalho ultra-compacto (Título + Abas + CTAs) */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-border pb-2">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1.5">
          <h1 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
            Vendas
          </h1>
          <nav
            className="flex items-center gap-0.5 overflow-x-auto"
            aria-label="Visões de vendas"
          >
            {abasVisiveis.map((aba) => {
              const ativa = abaAtual === aba.valor;
              return (
                <button
                  key={aba.valor}
                  type="button"
                  disabled={pendente}
                  onClick={() => navegar({ aba: aba.valor, page: 1 })}
                  className={cn(
                    "inline-flex h-7 shrink-0 items-center rounded-md px-2.5 text-xs font-medium whitespace-nowrap transition-colors sm:text-[13px]",
                    ativa
                      ? "bg-nav-ativa text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {aba.rotulo}
                </button>
              );
            })}
          </nav>
        </div>

        {abaAtual !== "dashboard" ? (
          <div className="flex shrink-0 items-center gap-1.5">
            {podeCriar ? (
              <Button asChild tamanho="pequeno">
                <Link href={`/t/${slug}/vendas/nova`}>
                  <Plus aria-hidden="true" />
                  <span>Nova venda</span>
                </Link>
              </Button>
            ) : null}

            <div className="relative" ref={menuAcoesRef}>
              <Button
                type="button"
                tamanho="pequeno"
                variante="contorno"
                aria-expanded={menuAcoesAberto}
                aria-haspopup="menu"
                onClick={() => setMenuAcoesAberto((a) => !a)}
              >
                {executandoFerramenta ? (
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                ) : null}
                <span>Mais ações</span>
                <ChevronDown
                  className={cn(
                    "size-3.5 text-muted-foreground transition-transform",
                    menuAcoesAberto && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </Button>

              {menuAcoesAberto ? (
                <div
                  role="menu"
                  aria-label="Mais ações de vendas"
                  className="absolute right-0 top-full z-40 mt-1.5 w-52 rounded-xl border border-border bg-card p-1 shadow-flutuante"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuAcoesAberto(false);
                      setBoasVindas(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted"
                  >
                    <Sparkles className="size-3.5 text-muted-foreground" aria-hidden="true" />
                    Boas Vindas
                  </button>

                  {podeExportar ? (
                    <>
                      <div className="my-1 h-px bg-border" role="separator" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuAcoesAberto(false);
                          exportar(false);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted"
                      >
                        <FileSpreadsheet
                          className="size-3.5 text-muted-foreground"
                          aria-hidden="true"
                        />
                        Excel filtro
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuAcoesAberto(false);
                          exportar(true);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted"
                      >
                        <Download className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        Baixar base
                      </button>
                    </>
                  ) : null}

                  {podeMei ? (
                    <>
                      <div className="my-1 h-px bg-border" role="separator" />
                      <button
                        type="button"
                        role="menuitem"
                        disabled={pendMei}
                        onClick={() => {
                          setMenuAcoesAberto(false);
                          formMeiRef.current?.requestSubmit();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                      >
                        <Wrench className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        {pendMei ? "Classificando CNPJs…" : "Classificar CNPJs"}
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={pendRazao}
                        onClick={() => {
                          setMenuAcoesAberto(false);
                          formRazaoRef.current?.requestSubmit();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted disabled:opacity-50"
                      >
                        <Wrench className="size-3.5 text-muted-foreground" aria-hidden="true" />
                        {pendRazao ? "Corrigindo razões…" : "Corrigir razões"}
                      </button>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}
      </header>

      {abaAtual !== "dashboard" ? (
        <>
          {/* Faixa 2: Barra de filtros compacta de 1 linha */}
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <form
              className="relative w-full sm:w-56 md:w-64"
              onSubmit={(e) => {
                e.preventDefault();
                navegar({ search: buscaLocal, page: 1 });
              }}
            >
              <button
                type="submit"
                aria-label="Buscar vendas"
                className="absolute top-1/2 left-2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <Search className="size-3.5" aria-hidden="true" />
              </button>
              <Input
                type="text"
                value={buscaLocal}
                onChange={(e) => setBuscaLocal(e.target.value)}
                placeholder="CPF, nome, O.S., telefone…"
                className="h-8 pr-7 pl-7 text-xs"
                aria-label="Buscar vendas"
              />
              {buscaLocal ? (
                <button
                  type="button"
                  aria-label="Limpar busca"
                  onClick={() => {
                    setBuscaLocal("");
                    navegar({ search: "", page: 1 });
                  }}
                  className="absolute top-1/2 right-1.5 inline-flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
                >
                  <X className="size-3" aria-hidden="true" />
                </button>
              ) : null}
            </form>

            {/* Chips compactos de status */}
            <div
              className="flex flex-1 flex-wrap items-center gap-1"
              role="group"
              aria-label="Filtrar por status"
            >
              {PILLS_ESTEIRA.map((p) => {
                const ativo = statusAtual === p.valor;
                const contagem =
                  contagensStatus[p.valor as keyof ContagensStatusVendas] ?? 0;
                return (
                  <button
                    key={p.valor || "todos"}
                    type="button"
                    disabled={pendente}
                    onClick={() => navegar({ status: p.valor, page: 1 })}
                    className={cn(
                      "inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium whitespace-nowrap transition-colors disabled:opacity-60",
                      ativo
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-card text-foreground hover:bg-muted",
                    )}
                  >
                    <span>{p.rotulo}</span>
                    <span
                      className={cn(
                        "tabular-nums",
                        ativo ? "text-primary-foreground/85" : "text-muted-foreground",
                      )}
                    >
                      {contagem.toLocaleString("pt-BR")}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Pílula do período + botão Filtros (Popover) */}
            <div className="relative ml-auto flex items-center gap-1.5" ref={popoverFiltrosRef}>
              <button
                type="button"
                onClick={() => setPopoverFiltrosAberto((a) => !a)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                aria-expanded={popoverFiltrosAberto}
                aria-haspopup="dialog"
              >
                <Calendar className="size-3.5 text-muted-foreground" aria-hidden="true" />
                <span className="tabular-nums">{rotuloPeriodoAtivo}</span>
              </button>

              <Button
                type="button"
                tamanho="pequeno"
                variante={popoverFiltrosAberto ? "primario" : "contorno"}
                aria-expanded={popoverFiltrosAberto}
                aria-haspopup="dialog"
                onClick={() => setPopoverFiltrosAberto((a) => !a)}
              >
                <SlidersHorizontal className="size-3.5" aria-hidden="true" />
                <span>Filtros</span>
                {filtrosAtivos > 0 ? (
                  <span
                    className={cn(
                      "inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[11px] font-semibold tabular-nums",
                      popoverFiltrosAberto
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-primary/12 text-primary",
                    )}
                  >
                    {filtrosAtivos}
                  </span>
                ) : null}
              </Button>

              {popoverFiltrosAberto ? (
                <div
                  role="dialog"
                  aria-label="Filtros de período"
                  className="absolute right-0 top-full z-40 mt-1.5 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card p-3.5 shadow-flutuante"
                >
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">
                      Período de vendas
                    </span>
                    <button
                      type="button"
                      aria-label="Fechar filtros"
                      onClick={() => setPopoverFiltrosAberto(false)}
                      className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    >
                      <X className="size-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <form
                    className="flex flex-col gap-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const semDatas = !di && !df;
                      setPopoverFiltrosAberto(false);
                      navegar({
                        search: buscaLocal,
                        data_inicio: di,
                        data_fim: df,
                        periodoTodos: semDatas,
                        page: 1,
                      });
                    }}
                  >
                    <div className="grid grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                        Início
                        <Input
                          type="date"
                          value={di}
                          onChange={(e) => setDi(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </label>
                      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                        Fim
                        <Input
                          type="date"
                          value={df}
                          onChange={(e) => setDf(e.target.value)}
                          className="h-8 text-xs"
                        />
                      </label>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-border pt-2.5">
                      <div className="flex items-center gap-1">
                        {!ehMesPadrao ? (
                          <Button
                            type="button"
                            tamanho="pequeno"
                            variante="discreto"
                            disabled={pendente}
                            onClick={() => {
                              setDi(mesPadrao.dataInicio);
                              setDf(mesPadrao.dataFim);
                              setPopoverFiltrosAberto(false);
                              navegar({
                                search: buscaLocal,
                                data_inicio: mesPadrao.dataInicio,
                                data_fim: mesPadrao.dataFim,
                                periodoTodos: false,
                                page: 1,
                              });
                            }}
                          >
                            <RotateCcw className="size-3" aria-hidden="true" />
                            Mês atual
                          </Button>
                        ) : null}
                        {!periodoTodos ? (
                          <Button
                            type="button"
                            tamanho="pequeno"
                            variante="discreto"
                            disabled={pendente}
                            onClick={() => {
                              setDi("");
                              setDf("");
                              setPopoverFiltrosAberto(false);
                              navegar({
                                search: buscaLocal,
                                data_inicio: "",
                                data_fim: "",
                                periodoTodos: true,
                                page: 1,
                              });
                            }}
                          >
                            <X className="size-3" aria-hidden="true" />
                            Limpar
                          </Button>
                        ) : null}
                      </div>

                      <Button type="submit" tamanho="pequeno" disabled={pendente}>
                        Aplicar
                      </Button>
                    </div>
                  </form>
                </div>
              ) : null}
            </div>
          </div>

          {/* Feedbacks de execução e resultado (WCAG AA + dispensável) */}
          {executandoFerramenta ? (
            <div
              role="status"
              className="flex shrink-0 items-center gap-2 rounded-lg border border-border bg-muted px-3 py-1.5 text-xs font-medium text-foreground"
            >
              <LoaderCircle className="size-3.5 animate-spin text-primary" aria-hidden="true" />
              <span>
                {pendMei
                  ? "Classificando CNPJs do histórico…"
                  : "Corrigindo razões sociais…"}
              </span>
            </div>
          ) : null}

          {!bannerDispensado && (erroAcao || sucessoAcao) ? (
            <div
              role={erroAcao ? "alert" : "status"}
              className={cn(
                "flex shrink-0 items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium",
                erroAcao
                  ? "border-destructive/30 bg-destructive/10 text-destructive"
                  : "border-success/30 bg-success/10 text-foreground",
              )}
            >
              <span>{erroAcao || sucessoAcao}</span>
              <button
                type="button"
                aria-label="Dispensar aviso"
                onClick={() =>
                  setDispensadoRef({
                    excluir: estExcluir,
                    wpp: estWpp,
                    mei: estMei,
                    razao: estRazao,
                  })
                }
                className="inline-flex size-5 shrink-0 items-center justify-center rounded hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </div>
          ) : null}

          {itens.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center">
              <p className="max-w-md text-sm text-muted-foreground">
                Nenhuma venda neste filtro. Cadastre a primeira ou ajuste o período.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {!periodoTodos ? (
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    onClick={() => {
                      setDi("");
                      setDf("");
                      navegar({
                        search: buscaLocal,
                        data_inicio: "",
                        data_fim: "",
                        periodoTodos: true,
                        page: 1,
                      });
                    }}
                  >
                    Ver toda a base
                  </Button>
                ) : null}
                {podeCriar ? (
                  <Button asChild tamanho="pequeno">
                    <Link href={`/t/${slug}/vendas/nova`}>Nova venda</Link>
                  </Button>
                ) : null}
              </div>
            </div>
          ) : (
            <>
              {/* Desktop (>= md): Tabela consolidada de 6 colunas — zero scroll horizontal em 1366px+ */}
              <AreaTabela className="hidden md:block">
                <TabelaOperacional className="min-w-0 table-fixed">
                  <CabecalhoTabela>
                    <tr>
                      <Th className="w-[106px]">Venda</Th>
                      <Th className="w-[26%]">Cliente</Th>
                      <Th className="w-[20%]">Plano / Vendedor</Th>
                      <Th className="w-[16%]">O.S. / Agend.</Th>
                      <Th className="w-[19%]">Status</Th>
                      <Th className="sticky top-0 right-0 z-20 w-[112px] border-l border-border/70 bg-card text-right shadow-[-6px_0_12px_-8px_rgb(15_23_42/0.12)] dark:shadow-[-6px_0_14px_-6px_rgb(2_6_23/0.65)]">
                        Ações
                      </Th>
                    </tr>
                  </CabecalhoTabela>
                  <tbody>
                    {itens.map((venda) => {
                      const esteira = (venda.status_esteira_nome || "").toUpperCase();
                      const podeReemitir =
                        esteira.includes("CANCELAD") ||
                        esteira.includes("PENDEN") ||
                        esteira === "INSTALADA";
                      const plano = nomeDoPlano(venda);
                      const vendedor = venda.vendedor_nome || "—";
                      const agendamentoData = venda.data_agendamento
                        ? formatarDiaMes(venda.data_agendamento)
                        : "—";
                      const turno = rotuloPeriodo(venda.periodo_agendamento);

                      return (
                        <LinhaTabela
                          key={venda.id}
                          className={cn(
                            "group transition-colors hover:bg-muted",
                            pendente && "opacity-70",
                          )}
                        >
                          {/* 1. Venda: #ID + data/hora compacta */}
                          <Td className="py-2">
                            <Link
                              href={`/t/${slug}/vendas/${venda.id}`}
                              className="block font-semibold text-foreground tabular-nums hover:text-primary hover:underline"
                            >
                              #{venda.id}
                            </Link>
                            <span className="block text-[11px] text-muted-foreground tabular-nums">
                              {formatarDataHoraCompacta(venda.data_criacao)}
                            </span>
                          </Td>

                          {/* 2. Cliente: Nome (truncate + title) + CPF/CNPJ mono + copiar */}
                          <Td className="py-2">
                            <Link
                              href={`/t/${slug}/vendas/${venda.id}`}
                              title={venda.cliente_nome_razao_social}
                              className="block truncate font-medium text-foreground hover:text-primary hover:underline"
                            >
                              {venda.cliente_nome_razao_social}
                            </Link>
                            <div className="mt-0.5 flex items-center gap-1">
                              <span
                                className="truncate font-mono text-[11px] text-muted-foreground tabular-nums"
                                title={venda.cliente_cpf_cnpj}
                              >
                                {venda.cliente_cpf_cnpj}
                              </span>
                              {venda.cliente_cpf_cnpj ? (
                                <BotaoCopiar valor={venda.cliente_cpf_cnpj} rotulo="CPF/CNPJ" />
                              ) : null}
                            </div>
                          </Td>

                          {/* 3. Plano / Vendedor */}
                          <Td className="py-2">
                            <span
                              className="block truncate text-[13px] font-medium text-foreground"
                              title={plano}
                            >
                              {plano}
                            </span>
                            <span
                              className="block truncate text-[11px] text-muted-foreground"
                              title={vendedor}
                            >
                              {vendedor}
                            </span>
                          </Td>

                          {/* 4. O.S. / Agendamento */}
                          <Td className="py-2">
                            <div className="flex items-center gap-1">
                              <span
                                className="truncate font-mono text-[13px] font-medium text-foreground tabular-nums"
                                title={venda.ordem_servico || "Sem O.S."}
                              >
                                {venda.ordem_servico || "—"}
                              </span>
                              {venda.ordem_servico ? (
                                <BotaoCopiar valor={venda.ordem_servico} rotulo="O.S." />
                              ) : null}
                            </div>
                            <span className="block truncate text-[11px] text-muted-foreground tabular-nums">
                              {agendamentoData}
                              {turno ? ` · ${turno}` : ""}
                            </span>
                          </Td>

                          {/* 5. Status: Auditoria + Esteira + selo âmbar condicional de Pendência */}
                          <Td className="py-2">
                            <div className="flex flex-wrap items-center gap-1">
                              <BadgeStatus>{nomeDoStatusTratamento(venda)}</BadgeStatus>
                              <BadgeStatus>{nomeDoStatusEsteira(venda)}</BadgeStatus>
                              {venda.motivo_pendencia_nome ? (
                                <span
                                  title={`Pendência: ${venda.motivo_pendencia_nome}`}
                                  className="inline-flex max-w-full items-center gap-1 rounded-full bg-warning/14 px-2 py-0.5 text-[11px] font-medium text-warning"
                                >
                                  <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
                                  <span className="truncate">{venda.motivo_pendencia_nome}</span>
                                </span>
                              ) : null}
                            </div>
                          </Td>

                          {/* 6. Ações sticky à direita com botões-ícone discretos */}
                          <Td className="sticky right-0 z-[5] border-l border-border/70 bg-card py-2 shadow-[-6px_0_12px_-8px_rgb(15_23_42/0.12)] transition-colors group-hover:bg-muted dark:shadow-[-6px_0_14px_-6px_rgb(2_6_23/0.65)]">
                            <div className="flex items-center justify-end gap-0.5">
                              <Link
                                href={`/t/${slug}/vendas/${venda.id}`}
                                title="Editar venda"
                                aria-label={`Editar venda #${venda.id}`}
                                className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-primary/10 hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                              >
                                <Pencil className="size-3.5" aria-hidden="true" />
                              </Link>

                              <form action={acaoWpp}>
                                <input type="hidden" name="slug" value={slug} />
                                <input type="hidden" name="venda_id" value={venda.id} />
                                <button
                                  type="submit"
                                  disabled={pendWpp}
                                  title="Reenviar WhatsApp de aprovação"
                                  aria-label={`Reenviar WhatsApp da venda #${venda.id}`}
                                  className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-success/12 hover:text-success focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
                                >
                                  <MessageCircle className="size-3.5" aria-hidden="true" />
                                </button>
                              </form>

                              {podeReemitir ? (
                                <button
                                  type="button"
                                  onClick={() => setReemissaoId(venda.id)}
                                  title="Solicitar reemissão"
                                  aria-label={`Solicitar reemissão da venda #${venda.id}`}
                                  className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-warning/14 hover:text-warning focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                                >
                                  <RefreshCw className="size-3.5" aria-hidden="true" />
                                </button>
                              ) : null}

                              <button
                                type="button"
                                disabled={pendExcluir}
                                onClick={() => setVendaParaExcluir(venda.id)}
                                title="Excluir venda"
                                aria-label={`Excluir venda #${venda.id}`}
                                className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/12 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:opacity-50"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </button>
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
                {itens.map((venda) => {
                  const esteira = (venda.status_esteira_nome || "").toUpperCase();
                  const podeReemitir =
                    esteira.includes("CANCELAD") ||
                    esteira.includes("PENDEN") ||
                    esteira === "INSTALADA";
                  const plano = nomeDoPlano(venda);
                  const vendedor = venda.vendedor_nome || "—";
                  const agendamentoData = venda.data_agendamento
                    ? formatarDiaMes(venda.data_agendamento)
                    : "—";
                  const turno = rotuloPeriodo(venda.periodo_agendamento);

                  return (
                    <article
                      key={venda.id}
                      className={cn(
                        "flex flex-col gap-2 rounded-xl border border-border bg-card p-3",
                        pendente && "opacity-70",
                      )}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-2">
                          <Link
                            href={`/t/${slug}/vendas/${venda.id}`}
                            className="text-sm font-semibold text-foreground tabular-nums hover:underline"
                          >
                            #{venda.id}
                          </Link>
                          <span className="text-xs text-muted-foreground tabular-nums">
                            {formatarDataHoraCompacta(venda.data_criacao)}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1">
                          <BadgeStatus>{nomeDoStatusTratamento(venda)}</BadgeStatus>
                          <BadgeStatus>{nomeDoStatusEsteira(venda)}</BadgeStatus>
                        </div>
                      </div>

                      {venda.motivo_pendencia_nome ? (
                        <div className="inline-flex w-fit max-w-full items-center gap-1 rounded-full bg-warning/14 px-2 py-0.5 text-[11px] font-medium text-warning">
                          <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{venda.motivo_pendencia_nome}</span>
                        </div>
                      ) : null}

                      <div className="flex flex-col gap-1 text-xs">
                        <div>
                          <Link
                            href={`/t/${slug}/vendas/${venda.id}`}
                            className="text-sm font-medium text-foreground hover:underline"
                          >
                            {venda.cliente_nome_razao_social}
                          </Link>
                          <div className="flex items-center gap-1 text-muted-foreground">
                            <span className="font-mono tabular-nums">
                              {venda.cliente_cpf_cnpj}
                            </span>
                            {venda.cliente_cpf_cnpj ? (
                              <BotaoCopiar
                                valor={venda.cliente_cpf_cnpj}
                                rotulo="CPF/CNPJ"
                                sempreVisivel
                              />
                            ) : null}
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2 border-t border-border/60 pt-1.5">
                          <div className="min-w-0">
                            <span className="block truncate font-medium text-foreground">
                              {plano}
                            </span>
                            <span className="block truncate text-muted-foreground">
                              {vendedor}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1">
                              <span className="truncate font-mono font-medium text-foreground tabular-nums">
                                O.S. {venda.ordem_servico || "—"}
                              </span>
                              {venda.ordem_servico ? (
                                <BotaoCopiar
                                  valor={venda.ordem_servico}
                                  rotulo="O.S."
                                  sempreVisivel
                                />
                              ) : null}
                            </div>
                            <span className="block truncate text-muted-foreground tabular-nums">
                              {agendamentoData}
                              {turno ? ` · ${turno}` : ""}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 pt-2">
                        <Button asChild tamanho="pequeno" variante="contorno" className="flex-1">
                          <Link href={`/t/${slug}/vendas/${venda.id}`}>
                            <Pencil className="size-3.5" aria-hidden="true" />
                            Editar
                          </Link>
                        </Button>

                        <form action={acaoWpp} className="flex-1">
                          <input type="hidden" name="slug" value={slug} />
                          <input type="hidden" name="venda_id" value={venda.id} />
                          <Button
                            type="submit"
                            tamanho="pequeno"
                            variante="contorno"
                            disabled={pendWpp}
                            className="w-full"
                          >
                            <MessageCircle className="size-3.5 text-success" aria-hidden="true" />
                            WPP
                          </Button>
                        </form>

                        {podeReemitir ? (
                          <Button
                            type="button"
                            tamanho="pequeno"
                            variante="contorno"
                            onClick={() => setReemissaoId(venda.id)}
                          >
                            <RefreshCw className="size-3.5" aria-hidden="true" />
                            Reemissão
                          </Button>
                        ) : null}

                        <Button
                          type="button"
                          tamanho="pequeno"
                          variante="contorno"
                          disabled={pendExcluir}
                          onClick={() => setVendaParaExcluir(venda.id)}
                          aria-label={`Excluir venda #${venda.id}`}
                          className="text-muted-foreground hover:border-destructive/40 hover:bg-destructive/10 hover:text-destructive"
                        >
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </article>
                  );
                })}
              </div>

              {/* Rodapé de paginação compacto e fixo */}
              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-1.5 text-xs text-muted-foreground">
                <span className="tabular-nums">
                  Mostrando <strong className="font-medium text-foreground">{inicioItem}</strong>–
                  <strong className="font-medium text-foreground">{fimItem}</strong> de{" "}
                  <strong className="font-medium text-foreground">
                    {total.toLocaleString("pt-BR")}
                  </strong>{" "}
                  {total === 1 ? "venda" : "vendas"} · Página{" "}
                  <strong className="font-medium text-foreground">{pagina}</strong> de{" "}
                  <strong className="font-medium text-foreground">{totalPaginas}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    disabled={pendente || !temAnterior || pagina <= 1}
                    onClick={() => navegar({ page: Math.max(1, pagina - 1) })}
                  >
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                    Anterior
                  </Button>
                  <Button
                    type="button"
                    tamanho="pequeno"
                    variante="contorno"
                    disabled={pendente || !temProxima}
                    onClick={() => navegar({ page: pagina + 1 })}
                  >
                    Próxima
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </>
      ) : (
        children
      )}

      <ModalReemissao
        slug={slug}
        vendaId={reemissaoId || 0}
        aberto={reemissaoId != null}
        onFechar={() => setReemissaoId(null)}
      />
      <ModalBoasVindas slug={slug} aberto={boasVindas} onFechar={() => setBoasVindas(false)} />
      <ModalConfirmacao
        aberto={vendaParaExcluir !== null}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendExcluir) setVendaParaExcluir(null);
        }}
        titulo={`Excluir venda #${vendaParaExcluir ?? ""}`}
        descricao={`Tem certeza que deseja excluir a venda #${vendaParaExcluir ?? ""}? Ela será removida da listagem ativa.`}
        rotuloConfirmar="Excluir venda"
        variante="perigo"
        loading={pendExcluir}
        onConfirmar={confirmarExclusaoVenda}
      />
    </div>
  );
}
