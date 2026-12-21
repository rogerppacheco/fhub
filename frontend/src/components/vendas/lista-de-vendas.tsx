"use client";

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition, type ReactNode } from "react";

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
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  formatarData,
  formatarDataHora,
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
  const [di, setDi] = useState(dataInicio);
  const [df, setDf] = useState(dataFim);
  const [filtrosAbertos, setFiltrosAbertos] = useState(true);
  const [reemissaoId, setReemissaoId] = useState<number | null>(null);
  const [boasVindas, setBoasVindas] = useState(false);
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirVenda, ACAO_VENDA_INICIAL);
  const [estWpp, acaoWpp, pendWpp] = useActionState(reenviarWhatsappAprovacao, ACAO_VENDA_INICIAL);
  const [estMei, acaoMei, pendMei] = useActionState(classificarMeiHistorico, ACAO_VENDA_INICIAL);
  const [estRazao, acaoRazao, pendRazao] = useActionState(corrigirRazaoSocialCnpj, ACAO_VENDA_INICIAL);

  useEffect(() => {
    setBuscaLocal(buscaAtual);
  }, [buscaAtual]);

  useEffect(() => {
    setDi(dataInicio);
    setDf(dataFim);
  }, [dataInicio, dataFim]);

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
    (buscaLocal.trim().length >= 2 || buscaAtual.trim().length >= 2 ? 1 : 0) +
    (di || df ? 1 : 0);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2">
        <h1 className="flex h-control-compact items-center text-lg font-semibold tracking-tight">
          Vendas
        </h1>
        {abaAtual !== "dashboard" ? (
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {podeCriar ? (
              <Button asChild tamanho="pequeno">
                <Link href={`/t/${slug}/vendas/nova`}>
                  <Plus aria-hidden="true" />
                  Nova venda
                </Link>
              </Button>
            ) : null}
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              onClick={() => setBoasVindas(true)}
            >
              Boas Vindas
            </Button>
            {podeExportar ? (
              <>
                <Button
                  type="button"
                  tamanho="pequeno"
                  variante="contorno"
                  onClick={() => exportar(false)}
                >
                  Excel filtro
                </Button>
                <Button
                  type="button"
                  tamanho="pequeno"
                  variante="contorno"
                  onClick={() => exportar(true)}
                >
                  Baixar base
                </Button>
              </>
            ) : null}
            {podeMei ? (
              <>
                <form action={acaoMei}>
                  <input type="hidden" name="slug" value={slug} />
                  <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendMei}>
                    Classificar CNPJs
                  </Button>
                </form>
                <form action={acaoRazao}>
                  <input type="hidden" name="slug" value={slug} />
                  <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendRazao}>
                    Corrigir razões
                  </Button>
                </form>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      <nav
        className="flex shrink-0 gap-1 overflow-x-auto border-b border-border"
        aria-label="Visões de vendas"
      >
        {abasVisiveis.map((aba) => (
          <button
            key={aba.valor}
            type="button"
            disabled={pendente}
            onClick={() => navegar({ aba: aba.valor, page: 1 })}
            className={cn(
              "inline-flex h-control-compact shrink-0 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors",
              abaAtual === aba.valor
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {aba.rotulo}
          </button>
        ))}
      </nav>

      {abaAtual !== "dashboard" ? (
        <>
          <div className="shrink-0 rounded-lg border border-border bg-card">
            <button
              type="button"
              className="flex h-control-compact w-full items-center gap-2 px-3 text-sm font-medium"
              aria-expanded={filtrosAbertos}
              onClick={() => setFiltrosAbertos((aberto) => !aberto)}
            >
              <SlidersHorizontal className="size-3.5 text-muted-foreground" aria-hidden="true" />
              Filtros
              {periodoTodos ? (
                <Badge tom="neutro">Base completa</Badge>
              ) : di && df ? (
                <span className="text-xs font-normal text-muted-foreground tabular-nums">
                  ({formatarData(di)} a {formatarData(df)})
                </span>
              ) : null}
              {!filtrosAbertos && filtrosAtivos > 0 ? (
                <Badge tom="marca">
                  {filtrosAtivos} {filtrosAtivos === 1 ? "ativo" : "ativos"}
                </Badge>
              ) : null}
              <ChevronDown
                className={cn(
                  "ml-auto size-4 text-muted-foreground transition-transform",
                  filtrosAbertos && "rotate-180",
                )}
                aria-hidden="true"
              />
            </button>

            {filtrosAbertos ? (
              <div className="flex flex-col gap-2 border-t border-border px-3 py-2">
                <div className="flex flex-wrap gap-1.5">
                  {PILLS_ESTEIRA.map((p) => (
                    <Button
                      key={p.valor || "todos"}
                      type="button"
                      tamanho="pequeno"
                      variante={statusAtual === p.valor ? "primario" : "contorno"}
                      disabled={pendente}
                      onClick={() => navegar({ status: p.valor, page: 1 })}
                    >
                      {p.rotulo} (
                      {(
                        contagensStatus[p.valor as keyof ContagensStatusVendas] ?? 0
                      ).toLocaleString("pt-BR")}
                      )
                    </Button>
                  ))}
                </div>

                <form
                  className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const semDatas = !di && !df;
                    navegar({
                      search: buscaLocal,
                      data_inicio: di,
                      data_fim: df,
                      periodoTodos: semDatas,
                      page: 1,
                    });
                  }}
                >
                  <div className="relative w-full sm:max-w-xs">
                    <Search
                      className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <Input
                      type="search"
                      value={buscaLocal}
                      onChange={(e) => setBuscaLocal(e.target.value)}
                      placeholder="CPF, nome, O.S., telefone"
                      className="h-control-compact pl-8"
                      aria-label="Buscar vendas"
                    />
                  </div>
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    Início
                    <Input
                      type="date"
                      value={di}
                      onChange={(e) => setDi(e.target.value)}
                      className="h-control-compact"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-xs text-muted-foreground">
                    Fim
                    <Input
                      type="date"
                      value={df}
                      onChange={(e) => setDf(e.target.value)}
                      className="h-control-compact"
                    />
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button type="submit" tamanho="pequeno" disabled={pendente}>
                      Filtrar
                    </Button>
                    {!periodoTodos ? (
                      <Button
                        type="button"
                        tamanho="pequeno"
                        variante="contorno"
                        disabled={pendente}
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
                        <X className="size-3.5" aria-hidden="true" />
                        Limpar período
                      </Button>
                    ) : null}
                    {!ehMesPadrao ? (
                      <Button
                        type="button"
                        tamanho="pequeno"
                        variante="contorno"
                        disabled={pendente}
                        onClick={() => {
                          setDi(mesPadrao.dataInicio);
                          setDf(mesPadrao.dataFim);
                          navegar({
                            search: buscaLocal,
                            data_inicio: mesPadrao.dataInicio,
                            data_fim: mesPadrao.dataFim,
                            periodoTodos: false,
                            page: 1,
                          });
                        }}
                      >
                        <RotateCcw className="size-3.5" aria-hidden="true" />
                        Mês atual
                      </Button>
                    ) : null}
                  </div>
                </form>
              </div>
            ) : null}
          </div>

          {estExcluir.erro || estWpp.erro || estMei.erro || estRazao.erro ? (
            <p role="alert" className="shrink-0 text-sm text-destructive">
              {estExcluir.erro || estWpp.erro || estMei.erro || estRazao.erro}
            </p>
          ) : null}
          {estExcluir.ok || estWpp.ok || estMei.ok || estRazao.ok ? (
            <p role="status" className="shrink-0 text-sm text-muted-foreground">
              {estExcluir.detalhe || estWpp.detalhe || estMei.detalhe || estRazao.detalhe}
            </p>
          ) : null}

          {itens.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center">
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
              <AreaTabela>
                <TabelaOperacional>
                  <CabecalhoTabela>
                    <tr>
                      <Th>#</Th>
                      <Th>Data</Th>
                      <Th>Cliente</Th>
                      <Th>Vendedor</Th>
                      <Th>Plano</Th>
                      <Th>O.S.</Th>
                      <Th>Agendamento</Th>
                      <Th>Auditoria</Th>
                      <Th>Esteira</Th>
                      <Th>Pendência</Th>
                      <Th>Ações</Th>
                    </tr>
                  </CabecalhoTabela>
                  <tbody>
                    {itens.map((venda) => {
                      const esteira = (venda.status_esteira_nome || "").toUpperCase();
                      const podeReemitir =
                        esteira.includes("CANCELAD") ||
                        esteira.includes("PENDEN") ||
                        esteira === "INSTALADA";
                      return (
                        <LinhaTabela key={venda.id} className={cn(pendente && "opacity-70")}>
                          <Td className="tabular-nums">
                            <Link
                              href={`/t/${slug}/vendas/${venda.id}`}
                              className="font-medium hover:underline"
                            >
                              {venda.id}
                            </Link>
                          </Td>
                          <Td className="whitespace-nowrap text-muted-foreground">
                            {formatarDataHora(venda.data_criacao)}
                          </Td>
                          <Td>
                            <Link
                              href={`/t/${slug}/vendas/${venda.id}`}
                              className="font-medium hover:underline"
                            >
                              {venda.cliente_nome_razao_social}
                            </Link>
                            <p className="text-xs text-muted-foreground tabular-nums">
                              {venda.cliente_cpf_cnpj}
                            </p>
                          </Td>
                          <Td className="text-muted-foreground">{venda.vendedor_nome || "—"}</Td>
                          <Td>{nomeDoPlano(venda)}</Td>
                          <Td className="tabular-nums">{venda.ordem_servico || "—"}</Td>
                          <Td className="whitespace-nowrap">
                            {formatarData(venda.data_agendamento)}
                            {venda.periodo_agendamento ? (
                              <span className="ml-1 text-xs text-muted-foreground">
                                {rotuloPeriodo(venda.periodo_agendamento)}
                              </span>
                            ) : null}
                          </Td>
                          <Td>
                            <BadgeStatus>{nomeDoStatusTratamento(venda)}</BadgeStatus>
                          </Td>
                          <Td>
                            <BadgeStatus>{nomeDoStatusEsteira(venda)}</BadgeStatus>
                          </Td>
                          <Td className="text-muted-foreground">
                            {venda.motivo_pendencia_nome ? (
                              <BadgeStatus tom="alerta">{venda.motivo_pendencia_nome}</BadgeStatus>
                            ) : (
                              "—"
                            )}
                          </Td>
                          <Td>
                            <div className="flex flex-wrap gap-1">
                              <Button asChild tamanho="pequeno" variante="contorno">
                                <Link href={`/t/${slug}/vendas/${venda.id}`}>Editar</Link>
                              </Button>
                              <form action={acaoWpp}>
                                <input type="hidden" name="slug" value={slug} />
                                <input type="hidden" name="venda_id" value={venda.id} />
                                <Button
                                  type="submit"
                                  tamanho="pequeno"
                                  variante="contorno"
                                  disabled={pendWpp}
                                >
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
                                  Reemissão
                                </Button>
                              ) : null}
                              <form
                                action={acaoExcluir}
                                onSubmit={(e) => {
                                  if (!confirm(`Excluir venda #${venda.id}?`)) e.preventDefault();
                                }}
                              >
                                <input type="hidden" name="slug" value={slug} />
                                <input type="hidden" name="venda_id" value={venda.id} />
                                <Button
                                  type="submit"
                                  tamanho="pequeno"
                                  variante="perigo"
                                  disabled={pendExcluir}
                                >
                                  Excluir
                                </Button>
                              </form>
                            </div>
                          </Td>
                        </LinhaTabela>
                      );
                    })}
                  </tbody>
                </TabelaOperacional>
              </AreaTabela>

              <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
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
    </div>
  );
}
