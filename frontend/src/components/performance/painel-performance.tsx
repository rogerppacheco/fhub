"use client";

import {
  Bot,
  ChevronDown,
  FileSpreadsheet,
  Filter,
  MessageSquareShare,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState, type FormEvent, type ReactNode } from "react";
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
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FaixaKpis, type ItemKpi } from "@/components/ui/faixa-kpis";
import { Input } from "@/components/ui/input";
import {
  enviarWhatsappPerformance,
  excluirRegraPerformance,
  historicoEnvioPerformance,
  listarRegrasPerformance,
  salvarRegraPerformance,
  type EstadoPerformance,
} from "@/lib/acoes-performance";
import { CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { cn } from "@/lib/utils";

export type AbaPerformance = "hoje" | "semana" | "mes" | "gestao" | "atuacao";

const ABAS: { valor: AbaPerformance; rotulo: string }[] = [
  { valor: "hoje", rotulo: "Hoje" },
  { valor: "semana", rotulo: "Semanal" },
  { valor: "mes", rotulo: "Mensal" },
  { valor: "gestao", rotulo: "Gestão" },
  { valor: "atuacao", rotulo: "Atuação em Campo" },
];

const INICIAL: EstadoPerformance = {};

const MAPA_EXCEL: Record<string, string> = {
  hoje: "HOJE",
  semana: "SEMANAL",
  mes: "MENSAL",
  gestao: "GESTAO",
};

const CHAVES_FILTRO = [
  "canal",
  "cluster",
  "supervisor",
  "vendedor_ativo",
  "mes_referencia",
  "semana_segunda",
  "gestao_visao",
  "gestao_tipo",
] as const;

const CLASSE_SELECT_FILTRO =
  "h-control-compact rounded-md border border-input bg-card px-2 text-xs text-foreground";

const CLASSE_SELECT_FORM =
  "h-control-form w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm text-foreground";

type Props = {
  slug: string;
  aba: AbaPerformance;
  filtros: Record<string, string>;
  painel: Record<string, unknown> | null;
  atuacao: Record<string, unknown> | null;
};

function num(v: unknown) {
  return typeof v === "number" ? v : Number(v) || 0;
}

function Celula({ children }: { children: ReactNode }) {
  return <Td className="whitespace-nowrap text-right tabular-nums">{children}</Td>;
}

export function PainelPerformance({ slug, aba, filtros, painel, atuacao }: Props) {
  const router = useRouter();
  const [painelRobo, setPainelRobo] = useState(false);
  const [painelWpp, setPainelWpp] = useState(false);
  const [filtrosExtrasAberto, setFiltrosExtrasAberto] = useState(false);

  const [canal, setCanal] = useState(filtros.canal || "");
  const [cluster, setCluster] = useState(filtros.cluster || "");
  const [vendedorAtivo, setVendedorAtivo] = useState(filtros.vendedor_ativo || "");

  const [estListar, acaoListar, pendListar] = useActionState(
    async (prev: EstadoPerformance, fd: FormData) => {
      const res = await listarRegrasPerformance(prev, fd);
      if (res.erro) toast.error(res.erro);
      return res;
    },
    INICIAL,
  );
  const [, acaoSalvar, pendSalvar] = useActionState(
    async (prev: EstadoPerformance, fd: FormData) => {
      const res = await salvarRegraPerformance(prev, fd);
      if (res.ok) toast.success(res.detalhe || "Regra do robô salva.");
      else if (res.erro) toast.error(res.erro);
      return res;
    },
    INICIAL,
  );
  const [, acaoExcluir, pendExcluir] = useActionState(
    async (prev: EstadoPerformance, fd: FormData) => {
      const res = await excluirRegraPerformance(prev, fd);
      if (res.ok) toast.success(res.detalhe || "Regra removida.");
      else if (res.erro) toast.error(res.erro);
      return res;
    },
    INICIAL,
  );
  const [estHist, acaoHist, pendHist] = useActionState(
    async (prev: EstadoPerformance, fd: FormData) => {
      const res = await historicoEnvioPerformance(prev, fd);
      if (res.erro) toast.error(res.erro);
      return res;
    },
    INICIAL,
  );
  const [, acaoWpp, pendWpp] = useActionState(
    async (prev: EstadoPerformance, fd: FormData) => {
      const res = await enviarWhatsappPerformance(prev, fd);
      if (res.ok) {
        toast.success(res.detalhe || "Imagem enviada via WhatsApp.");
        setPainelWpp(false);
      } else if (res.erro) {
        toast.error(res.erro);
      }
      return res;
    },
    INICIAL,
  );

  const totais = (painel?.totais || {}) as Record<string, unknown>;
  const periodo = (painel?.periodo || {}) as Record<string, unknown>;
  const podeExportar = Boolean(painel?.pode_exportar_excel);
  const supervisores = Array.isArray(painel?.supervisores)
    ? (painel!.supervisores as Array<{ id: number; nome?: string; username?: string }>)
    : [];
  const gestao = (painel?.gestao || {}) as Record<string, unknown>;
  const rowsGestao = Array.isArray(gestao.rows_vendedor)
    ? (gestao.rows_vendedor as Array<Record<string, unknown>>)
    : [];
  const labelsGestao = Array.isArray(gestao.labels)
    ? (gestao.labels as Array<{ label?: string; mes?: string }>)
    : [];

  function navegarFiltros(dados: Record<string, string>) {
    const q = new URLSearchParams();
    if (aba !== "hoje") q.set("aba", aba);
    for (const chave of CHAVES_FILTRO) {
      const v = (dados[chave] || "").trim();
      if (v) q.set(chave, v);
    }
    const qs = q.toString();
    router.push(qs ? `/t/${slug}/performance?${qs}` : `/t/${slug}/performance`);
  }

  function aplicarFiltrosInline(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const merged: Record<string, string> = {
      ...filtros,
      canal,
      cluster,
      vendedor_ativo: vendedorAtivo,
    };
    for (const chave of CHAVES_FILTRO) {
      if (fd.has(chave)) {
        merged[chave] = String(fd.get(chave) || "").trim();
      }
    }
    navegarFiltros(merged);
  }

  function aplicarFiltrosExtras(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const merged: Record<string, string> = { ...filtros };
    for (const chave of CHAVES_FILTRO) {
      if (fd.has(chave)) {
        merged[chave] = String(fd.get(chave) || "").trim();
      }
    }
    setCanal(merged.canal || "");
    setCluster(merged.cluster || "");
    setVendedorAtivo(merged.vendedor_ativo || "");
    setFiltrosExtrasAberto(false);
    navegarFiltros(merged);
  }

  function limparTodosFiltros() {
    setCanal("");
    setCluster("");
    setVendedorAtivo("");
    setFiltrosExtrasAberto(false);
    const qs = aba !== "hoje" ? `?aba=${aba}` : "";
    router.push(`/t/${slug}/performance${qs}`);
  }

  const excelPeriodo = MAPA_EXCEL[aba] || "HOJE";
  const excelQs = new URLSearchParams({ periodo: excelPeriodo });
  for (const [k, v] of Object.entries(filtros)) {
    if (v) excelQs.set(k, v);
  }

  const extrasAtivos = [filtros.canal, filtros.cluster, filtros.vendedor_ativo].filter(Boolean).length;
  const totalFiltrosAtivos = Object.values(filtros).filter(Boolean).length;

  const kpis: ItemKpi[] =
    aba !== "atuacao" && aba !== "gestao"
      ? [
          { id: "total", rotulo: `Total ${aba}`, valor: String(totais[aba] ?? "—") },
          {
            id: "dvu",
            rotulo: `DVU ${aba}`,
            valor: String(
              totais[`dvu_${aba === "semana" ? "semana" : aba === "mes" ? "mes" : "hoje"}`] ?? "—",
            ),
            tom: "marca",
          },
          { id: "dvu_m1", rotulo: "DVU M-1", valor: String(totais.dvu_m1 ?? "—") },
        ]
      : [];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">Performance</h1>
          <nav aria-label="Visões de performance" className="flex shrink-0 gap-1 overflow-x-auto">
            {ABAS.map(({ valor, rotulo }) => {
              const q = new URLSearchParams(filtros);
              if (valor !== "hoje") q.set("aba", valor);
              const href = q.toString()
                ? `/t/${slug}/performance?${q}`
                : `/t/${slug}/performance`;
              return (
                <Link
                  key={valor}
                  href={href}
                  aria-current={aba === valor ? "page" : undefined}
                  className={cn(
                    CLASSE_ABA_OPERACAO,
                    aba === valor
                      ? "border-foreground text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground",
                  )}
                >
                  {rotulo}
                </Link>
              );
            })}
          </nav>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" tamanho="pequeno" variante="contorno">
              Ações
              <ChevronDown className="size-3.5" aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {aba !== "atuacao" && podeExportar ? (
              <DropdownMenuItem asChild>
                <Link href={`/t/${slug}/performance/exportar?${excelQs.toString()}`}>
                  <FileSpreadsheet aria-hidden="true" />
                  Exportar Excel ({excelPeriodo.toLowerCase()})
                </Link>
              </DropdownMenuItem>
            ) : null}
            {aba === "atuacao" ? (
              <DropdownMenuItem asChild>
                <Link href={`/t/${slug}/performance/exportar-atuacao`}>
                  <FileSpreadsheet aria-hidden="true" />
                  Exportar Excel atuação
                </Link>
              </DropdownMenuItem>
            ) : null}
            <DropdownMenuItem onSelect={() => setPainelWpp(true)}>
              <MessageSquareShare aria-hidden="true" />
              Enviar imagem WhatsApp…
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setPainelRobo(true)}>
              <Bot aria-hidden="true" />
              Robô de performance…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
        <form onSubmit={aplicarFiltrosInline} className="flex flex-wrap items-center gap-1.5">
          <select
            name="supervisor"
            aria-label="Supervisor"
            defaultValue={filtros.supervisor || ""}
            className={cn(CLASSE_SELECT_FILTRO, "max-w-[11rem]")}
          >
            <option value="">Supervisor: todos</option>
            {supervisores.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nome || s.username || s.id}
              </option>
            ))}
          </select>

          {aba === "semana" ? (
            <Input
              name="semana_segunda"
              type="date"
              aria-label="Semana (segunda-feira)"
              title="Semana (segunda-feira)"
              defaultValue={filtros.semana_segunda || String(periodo.semana_segunda || "")}
              className="h-control-compact w-36 text-xs"
            />
          ) : aba !== "atuacao" ? (
            <Input
              name="mes_referencia"
              aria-label="Mês de referência (AAAA-MM)"
              title="Mês de referência (AAAA-MM)"
              defaultValue={filtros.mes_referencia || String(periodo.mes_referencia || "")}
              placeholder="AAAA-MM"
              className="h-control-compact w-28 text-xs tabular-nums"
            />
          ) : null}

          {aba === "gestao" ? (
            <>
              <select
                name="gestao_visao"
                aria-label="Visão da gestão"
                defaultValue={filtros.gestao_visao || "VENDEDOR"}
                className={CLASSE_SELECT_FILTRO}
              >
                <option value="VENDEDOR">Vendedor</option>
                <option value="CANAL_CLUSTER">Canal/Cluster</option>
              </select>
              <select
                name="gestao_tipo"
                aria-label="Tipo de venda"
                defaultValue={filtros.gestao_tipo || "BRUTA"}
                className={CLASSE_SELECT_FILTRO}
              >
                <option value="BRUTA">Bruta</option>
                <option value="INSTALADA">Instalada</option>
              </select>
            </>
          ) : null}

          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            onClick={() => setFiltrosExtrasAberto(true)}
          >
            <SlidersHorizontal className="size-3.5" aria-hidden="true" />
            Filtros{extrasAtivos > 0 ? ` (${extrasAtivos})` : ""}
          </Button>

          <Button type="submit" tamanho="pequeno">
            <Filter className="size-3.5" aria-hidden="true" />
            Filtrar
          </Button>

          {totalFiltrosAtivos > 0 ? (
            <Button
              type="button"
              tamanho="pequeno"
              variante="discreto"
              onClick={limparTodosFiltros}
              title="Limpar filtros"
            >
              <X className="size-3.5" aria-hidden="true" />
              Limpar
            </Button>
          ) : null}
        </form>

        {kpis.length > 0 ? <FaixaKpis itens={kpis} /> : null}
      </div>

      {painel?.aviso ? (
        <p role="status" className="shrink-0 text-xs text-muted-foreground">
          {String(painel.aviso)}
        </p>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        {aba === "hoje" ? (
          <TabelaHoje itens={(painel?.hoje as Array<Record<string, unknown>>) || []} />
        ) : null}
        {aba === "semana" ? (
          <TabelaSemana itens={(painel?.semana as Array<Record<string, unknown>>) || []} />
        ) : null}
        {aba === "mes" ? (
          <TabelaMes itens={(painel?.mes as Array<Record<string, unknown>>) || []} />
        ) : null}
        {aba === "gestao" ? <TabelaGestao itens={rowsGestao} labels={labelsGestao} /> : null}
        {aba === "atuacao" ? <TabelaAtuacao payload={atuacao} /> : null}
      </div>

      <ModalPadrao
        aberto={filtrosExtrasAberto}
        onAbertoChange={setFiltrosExtrasAberto}
        titulo="Filtros de performance"
        subtitulo="Combine canal, cluster, status do vendedor e período de referência."
        rotuloAcao="Aplicar filtros"
        formId="form-filtros-extras-performance"
        className="max-w-lg"
      >
        <form
          id="form-filtros-extras-performance"
          onSubmit={aplicarFiltrosExtras}
          className="grid gap-3 sm:grid-cols-2"
        >
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Canal</span>
            <Input
              name="canal"
              defaultValue={canal}
              placeholder="Ex.: PAP, DIGITAL"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Cluster</span>
            <Input
              name="cluster"
              defaultValue={cluster}
              placeholder="Ex.: CL1"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Supervisor</span>
            <select
              name="supervisor"
              defaultValue={filtros.supervisor || ""}
              className={CLASSE_SELECT_FORM}
            >
              <option value="">Todos</option>
              {supervisores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome || s.username || s.id}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Vendedor ativo</span>
            <select
              name="vendedor_ativo"
              defaultValue={vendedorAtivo}
              className={CLASSE_SELECT_FORM}
            >
              <option value="">Padrão</option>
              <option value="1">Somente ativos</option>
              <option value="0">Incluir inativos</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Mês ref. (AAAA-MM)</span>
            <Input
              name="mes_referencia"
              defaultValue={filtros.mes_referencia || String(periodo.mes_referencia || "")}
              placeholder="2026-12"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Semana (2ª)</span>
            <Input
              name="semana_segunda"
              type="date"
              defaultValue={filtros.semana_segunda || String(periodo.semana_segunda || "")}
            />
          </label>
        </form>
      </ModalPadrao>

      <ModalPadrao
        aberto={painelWpp}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendWpp) setPainelWpp(false);
        }}
        titulo="Enviar imagem WhatsApp"
        rotuloAcao="Gerar e enviar"
        formId="form-wpp-performance"
        loading={pendWpp}
      >
        <form id="form-wpp-performance" action={acaoWpp} className="flex flex-col gap-3">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="tipo" value={excelPeriodo === "GESTAO" ? "HOJE" : excelPeriodo} />
          <input type="hidden" name="canal" value={filtros.canal || ""} />
          <input type="hidden" name="cluster" value={filtros.cluster || ""} />
          <input type="hidden" name="mes_referencia" value={filtros.mes_referencia || ""} />
          <input type="hidden" name="semana_segunda" value={filtros.semana_segunda || ""} />
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Chat ID / telefone (vírgula)</span>
            <Input name="chat_id" required placeholder="grupo ou número" />
          </label>
        </form>
      </ModalPadrao>

      <Drawer
        aberto={painelRobo}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendSalvar) setPainelRobo(false);
        }}
        titulo="Robô de performance"
        subtitulo="Automatize disparos de relatórios no WhatsApp por horário ou intervalo."
        tamanho="lg"
        rotuloAcao="Salvar regra"
        formId="form-regra-performance"
        loading={pendSalvar}
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-1.5">
            <form action={acaoListar}>
              <input type="hidden" name="slug" value={slug} />
              <Button type="submit" tamanho="pequeno" disabled={pendListar}>
                {pendListar ? "…" : "Regras ativas"}
              </Button>
            </form>
            <form action={acaoHist}>
              <input type="hidden" name="slug" value={slug} />
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendHist}>
                {pendHist ? "…" : "Histórico hoje"}
              </Button>
            </form>
          </div>

          {(estListar.regras || []).length > 0 ? (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {(estListar.regras || []).map((r) => (
                <li
                  key={String(r.id)}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
                >
                  <span>
                    <strong>{String(r.nome)}</strong> · {String(r.tipo)} ·{" "}
                    {String(r.tipo_relatorio)} · pri {String(r.prioridade)}{" "}
                    {r.ativo ? "" : "(inativa)"}
                  </span>
                  <form action={acaoExcluir}>
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="id" value={String(r.id)} />
                    <Button
                      type="submit"
                      tamanho="pequeno"
                      variante="contorno"
                      disabled={pendExcluir}
                    >
                      Excluir
                    </Button>
                  </form>
                </li>
              ))}
            </ul>
          ) : null}

          {(estHist.historico || []).length > 0 ? (
            <ul className="divide-y divide-border rounded-lg border border-border">
              {(estHist.historico || []).map((h) => (
                <li key={String(h.id)} className="flex justify-between gap-2 px-3 py-2 text-sm">
                  <span>
                    {String(h.regra_nome)} ·{" "}
                    <BadgeStatus tom={h.sucesso ? "positivo" : "negativo"}>
                      {h.sucesso ? "OK" : "Falha"}
                    </BadgeStatus>{" "}
                    · {String(h.sucessos)}/{String(h.total_destinos)}
                  </span>
                  <span className="text-muted-foreground">{String(h.data_hora || "")}</span>
                </li>
              ))}
            </ul>
          ) : null}

          <form
            id="form-regra-performance"
            action={acaoSalvar}
            className="grid gap-2 sm:grid-cols-2"
          >
            <h3 className="text-sm font-semibold sm:col-span-2">Nova regra</h3>
            <input type="hidden" name="slug" value={slug} />
            <Input name="nome" placeholder="Nome" required />
            <Input name="prioridade" type="number" min={1} defaultValue={1} required />
            <select name="tipo" defaultValue="HORARIO" className={CLASSE_SELECT_FORM}>
              <option value="HORARIO">Diário</option>
              <option value="SEMANAL">Semanal</option>
            </select>
            <select name="tipo_relatorio" defaultValue="HOJE" className={CLASSE_SELECT_FORM}>
              <option value="HOJE">Hoje</option>
              <option value="SEMANAL">Semanal</option>
              <option value="MENSAL">Mensal</option>
            </select>
            <select name="canal_alvo" defaultValue="TODOS" className={CLASSE_SELECT_FORM}>
              <option value="TODOS">Todos canais</option>
              <option value="PAP">PAP</option>
              <option value="DIGITAL">Digital</option>
              <option value="RECEPTIVO">Receptivo</option>
              <option value="PARCEIRO">Parceiro</option>
            </select>
            <Input name="cluster_alvo" placeholder="Cluster alvo (opcional)" />
            <Input
              name="destinatarios"
              placeholder="Destinatários (IDs/tels)"
              required
              className="sm:col-span-2"
            />
            <select name="modo_envio" defaultValue="INTERVALO" className={CLASSE_SELECT_FORM}>
              <option value="INTERVALO">Intervalo</option>
              <option value="ESPECIFICO">Horários específicos</option>
            </select>
            <Input
              name="intervalo_minutos"
              type="number"
              defaultValue={60}
              placeholder="Intervalo min"
            />
            <Input name="hora_fim" type="number" defaultValue={19} placeholder="Hora fim" />
            <Input name="horarios_especificos" placeholder="Horários HH:MM, vírgula" />
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" name="ativo" value="1" defaultChecked />
              Ativa
            </label>
          </form>
        </div>
      </Drawer>
    </div>
  );
}

function TabelaHoje({ itens }: { itens: Array<Record<string, unknown>> }) {
  if (!itens.length) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Sem vendas hoje neste filtro.
      </p>
    );
  }
  return (
    <AreaTabela>
      <TabelaOperacional className="min-w-[40rem]">
        <CabecalhoTabela>
          <tr>
            <Th>Vendedor</Th>
            <Th>Canal</Th>
            <Th>Cluster</Th>
            <Th className="text-right">Total</Th>
            <Th className="text-right">CC</Th>
            <Th className="text-right">% CC</Th>
            <Th className="text-right">DVU</Th>
            <Th className="text-right">DVU M0</Th>
            <Th className="text-right">DVU M1</Th>
          </tr>
        </CabecalhoTabela>
        <tbody>
          {itens.map((r, i) => (
            <LinhaTabela key={String(r.vendedor ?? i)}>
              <Td className="font-medium">{String(r.vendedor)}</Td>
              <Td>{String(r.canal || "—")}</Td>
              <Td>{String(r.cluster || "—")}</Td>
              <Celula>{num(r.total)}</Celula>
              <Celula>{num(r.cc)}</Celula>
              <Celula>{num(r.pct_cc)}</Celula>
              <Celula>{num(r.dvu_hoje)}</Celula>
              <Celula>{num(r.dvu_m0)}</Celula>
              <Celula>{num(r.dvu_m1)}</Celula>
            </LinhaTabela>
          ))}
        </tbody>
      </TabelaOperacional>
    </AreaTabela>
  );
}

function TabelaSemana({ itens }: { itens: Array<Record<string, unknown>> }) {
  if (!itens.length) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Sem vendas na semana neste filtro.
      </p>
    );
  }
  const dias = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
  return (
    <AreaTabela>
      <TabelaOperacional className="min-w-[48rem]">
        <CabecalhoTabela>
          <tr>
            <Th>Vendedor</Th>
            <Th>Cluster</Th>
            {dias.map((d) => (
              <Th key={d} className="text-right">
                {d}
              </Th>
            ))}
            <Th className="text-right">Total</Th>
            <Th className="text-right">% CC</Th>
            <Th className="text-right">DVU</Th>
          </tr>
        </CabecalhoTabela>
        <tbody>
          {itens.map((r, i) => {
            const arr = Array.isArray(r.dias) ? (r.dias as number[]) : [];
            return (
              <LinhaTabela key={String(r.vendedor ?? i)}>
                <Td className="font-medium">{String(r.vendedor)}</Td>
                <Td>{String(r.cluster || "—")}</Td>
                {dias.map((_, di) => (
                  <Celula key={di}>{num(arr[di])}</Celula>
                ))}
                <Celula>{num(r.total)}</Celula>
                <Celula>{num(r.pct_cc)}</Celula>
                <Celula>{num(r.dvu)}</Celula>
              </LinhaTabela>
            );
          })}
        </tbody>
      </TabelaOperacional>
    </AreaTabela>
  );
}

function TabelaMes({ itens }: { itens: Array<Record<string, unknown>> }) {
  if (!itens.length) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Sem vendas no mês neste filtro.
      </p>
    );
  }
  return (
    <AreaTabela>
      <TabelaOperacional className="min-w-[52rem]">
        <CabecalhoTabela>
          <tr>
            <Th>Vendedor</Th>
            <Th>Cluster</Th>
            <Th className="text-right">Total</Th>
            <Th className="text-right">Inst.</Th>
            <Th className="text-right">Aprov.%</Th>
            <Th className="text-right">% CC</Th>
            <Th className="text-right">DVU</Th>
            <Th className="text-right">Pend</Th>
            <Th className="text-right">Agend</Th>
            <Th className="text-right">Canc</Th>
            <Th>Aval. cluster</Th>
          </tr>
        </CabecalhoTabela>
        <tbody>
          {itens.map((r, i) => (
            <LinhaTabela key={String(r.vendedor ?? i)}>
              <Td className="font-medium">{String(r.vendedor)}</Td>
              <Td>{String(r.cluster || "—")}</Td>
              <Celula>{num(r.total)}</Celula>
              <Celula>{num(r.instaladas)}</Celula>
              <Celula>{num(r.aproveitamento)}</Celula>
              <Celula>{num(r.pct_cc_total)}</Celula>
              <Celula>{num(r.dvu)}</Celula>
              <Celula>{num(r.pend)}</Celula>
              <Celula>{num(r.agend)}</Celula>
              <Celula>{num(r.canc)}</Celula>
              <Td className="text-muted-foreground">
                {r.avaliacao_cluster ? (
                  <BadgeStatus>{String(r.avaliacao_cluster)}</BadgeStatus>
                ) : (
                  "—"
                )}
              </Td>
            </LinhaTabela>
          ))}
        </tbody>
      </TabelaOperacional>
    </AreaTabela>
  );
}

function TabelaGestao({
  itens,
  labels,
}: {
  itens: Array<Record<string, unknown>>;
  labels: Array<{ label?: string; mes?: string }>;
}) {
  if (!itens.length) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Sem dados de gestão neste filtro.
      </p>
    );
  }
  return (
    <AreaTabela>
      <TabelaOperacional className="min-w-[48rem]">
        <CabecalhoTabela>
          <tr>
            <Th>Grupo</Th>
            <Th>Canal</Th>
            <Th>Cluster</Th>
            <Th className="text-right">Ref</Th>
            <Th className="text-right">Comp</Th>
            <Th className="text-right">Var%</Th>
            <Th className="text-right">Meta%</Th>
            {labels.slice(0, 6).map((lb, i) => (
              <Th key={i} className="text-right">
                {lb.label || lb.mes || `M-${i}`}
              </Th>
            ))}
          </tr>
        </CabecalhoTabela>
        <tbody>
          {itens.map((r, i) => {
            const serie = Array.isArray(r.serie) ? (r.serie as number[]) : [];
            return (
              <LinhaTabela key={String(r.grupo ?? i)}>
                <Td className="font-medium">{String(r.grupo)}</Td>
                <Td>{String(r.canal || "—")}</Td>
                <Td>{String(r.cluster || "—")}</Td>
                <Celula>{num(r.ref_total)}</Celula>
                <Celula>{num(r.comp_total)}</Celula>
                <Celula>{num(r.var_pct)}</Celula>
                <Celula>{num(r.atingimento_meta)}</Celula>
                {labels.slice(0, 6).map((_, di) => (
                  <Celula key={di}>{num(serie[di])}</Celula>
                ))}
              </LinhaTabela>
            );
          })}
        </tbody>
      </TabelaOperacional>
    </AreaTabela>
  );
}

const ATUACAO_POR_PAGINA = 50;

function TabelaAtuacao({ payload }: { payload: Record<string, unknown> | null }) {
  const [pagina, setPagina] = useState(1);

  if (!payload) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Atuação em campo indisponível.
      </p>
    );
  }
  const meses = Array.isArray(payload.meses) ? (payload.meses as string[]) : [];
  const dados = Array.isArray(payload.dados)
    ? (payload.dados as Array<Record<string, unknown>>)
    : [];
  if (!dados.length) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Sem atuação no período.
      </p>
    );
  }

  const totalPaginas = Math.max(1, Math.ceil(dados.length / ATUACAO_POR_PAGINA));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const inicio = (paginaAtual - 1) * ATUACAO_POR_PAGINA;
  const fatia = dados.slice(inicio, inicio + ATUACAO_POR_PAGINA);
  const fim = inicio + fatia.length;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <AreaTabela>
        <TabelaOperacional className="min-w-[40rem]">
          <CabecalhoTabela>
            <tr>
              <Th>UF</Th>
              <Th>Cidade</Th>
              <Th>Bairro</Th>
              {meses.map((m) => (
                <Th key={m} className="text-right">
                  {m}
                </Th>
              ))}
              <Th className="text-right">Total 6m</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {fatia.map((r, i) => (
              <LinhaTabela key={`${r.estado}-${r.cidade}-${r.bairro}-${inicio + i}`}>
                <Td>{String(r.estado || "—")}</Td>
                <Td>{String(r.cidade || "—")}</Td>
                <Td>{String(r.bairro || "—")}</Td>
                {meses.map((_, mi) => (
                  <Celula key={mi}>{num(r[`mes_${mi}`])}</Celula>
                ))}
                <Celula>{num(r.total_6m)}</Celula>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>

      <div className="flex shrink-0 items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="tabular-nums">
          Mostrando {inicio + 1}–{fim} de {dados.length} registro(s) · pág. {paginaAtual}/
          {totalPaginas}
        </span>
        {totalPaginas > 1 ? (
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              disabled={paginaAtual <= 1}
              onClick={() => setPagina((p) => Math.max(1, p - 1))}
            >
              Anterior
            </Button>
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              disabled={paginaAtual >= totalPaginas}
              onClick={() => setPagina((p) => Math.min(totalPaginas, p + 1))}
            >
              Próxima
            </Button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
