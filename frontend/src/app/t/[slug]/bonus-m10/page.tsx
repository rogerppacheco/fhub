import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { Button } from "@/components/ui/button";
import { FaixaKpis, type ItemKpi } from "@/components/ui/faixa-kpis";
import { Input } from "@/components/ui/input";
import { chamarApi } from "@/lib/api";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { formatarDataHoraBr } from "@/lib/datas";
import { rotuloBonusM10, textoValorBonus, tomBonusM10 } from "@/lib/qualidade-kpis";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Bônus M10" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "m10" | "fpd" | "analise";

const PAGE_SIZE = 25;

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: "m10", rotulo: "Bônus M-10" },
  { valor: "fpd", rotulo: "FPD (Primeira Fatura)" },
  { valor: "analise", rotulo: "Análise de Buscas" },
];

type SafraM10Item = {
  id: number;
  mes_referencia?: string;
  mes_referencia_formatado?: string;
  total_instalados?: number;
  total_ativos?: number;
  total_elegivel_bonus?: number;
  valor_bonus_total?: number;
};

type ContratoM10Item = {
  id: number;
  numero_contrato?: string;
  cliente_nome?: string;
  vendedor_nome?: string;
  data_instalacao?: string;
  plano_atual?: string;
  status?: string;
  status_display?: string;
  faturas_pagas?: number;
  total_faturas?: number;
  elegivel?: boolean;
  status_bonus_m10?: string;
  valor_bonus?: number | null;
  status_fatura_fpd_display?: string;
  data_vencimento_fpd?: string;
};

type DashboardM10Dados = {
  total?: number;
  ativos?: number;
  elegiveis?: number;
  confirmados?: number;
  potenciais?: number;
  nao_elegiveis?: number;
  valor_total?: number;
  pode_ver_valor_bonus?: boolean;
  taxa_permanencia?: number;
  contratos?: ContratoM10Item[];
  page?: number;
  total_pages?: number;
  page_size?: number;
};

type FaturaFpdItem = {
  id: number;
  numero_contrato?: string;
  cliente_nome?: string;
  vendedor_nome?: string;
  data_vencimento?: string;
  valor?: number;
  data_pagamento?: string | null;
  status?: string;
  status_display?: string;
};

type DashboardFpdDados = {
  total_geradas?: number;
  total_pagas?: number;
  total_aberto?: number;
  taxa_fpd?: number;
  faturas?: FaturaFpdItem[];
  total?: number;
  page?: number;
  total_pages?: number;
};

type LogFpdItem = {
  id: number;
  nome_arquivo?: string;
  status?: string;
  status_display?: string;
  iniciado_em?: string | null;
  total_linhas?: number;
  total_processadas?: number;
  total_contratos_nao_encontrados?: number;
  usuario_nome?: string;
};

function primeiro(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

function abaValida(v: unknown): Aba {
  const s = Array.isArray(v) ? v[0] : v;
  if (s === "fpd" || s === "analise" || s === "m10") return s;
  return "m10";
}

function formatarMoeda(v: number | undefined): string {
  const n = typeof v === "number" && Number.isFinite(v) ? v : 0;
  return n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function tomStatus(status: string | undefined): "positivo" | "alerta" | "negativo" | "neutro" {
  const s = (status ?? "").toUpperCase();
  if (s === "ATIVO" || s === "PAGO" || s === "PAGA" || s === "SUCESSO" || s === "CONCLUIDO") {
    return "positivo";
  }
  if (s === "CANCELADO" || s === "ERRO" || s === "ATRASADO" || s === "INADIMPLENTE") {
    return "negativo";
  }
  if (s === "ABERTO" || s === "PENDENTE" || s === "PROCESSANDO") return "alerta";
  return "neutro";
}

function montarHref(
  slug: string,
  params: { aba: Aba; safra?: string; mes?: string; q?: string; page?: number },
) {
  const sp = new URLSearchParams();
  if (params.aba !== "m10") sp.set("aba", params.aba);
  if (params.safra) sp.set("safra", params.safra);
  if (params.mes) sp.set("mes", params.mes);
  if (params.q) sp.set("q", params.q);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  const qs = sp.toString();
  return qs ? `/t/${slug}/bonus-m10?${qs}` : `/t/${slug}/bonus-m10`;
}

async function api<T>(slug: string, caminho: string) {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return chamarApi<T>(caminho, { token, empresa: slug, tempoLimiteMs: 60_000 });
}

function RodapePaginacao({
  total,
  pagina,
  totalPaginas,
  hrefAnterior,
  hrefProxima,
}: {
  total: number;
  pagina: number;
  totalPaginas: number;
  hrefAnterior: string;
  hrefProxima: string;
}) {
  if (total <= 0) return null;
  const inicio = (pagina - 1) * PAGE_SIZE + 1;
  const fim = Math.min(total, pagina * PAGE_SIZE);
  return (
    <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
      <span className="tabular-nums">
        Mostrando {inicio}–{fim} de {total} · pág. {pagina}/{totalPaginas}
      </span>
      <div className="flex items-center gap-1.5">
        <Button asChild tamanho="pequeno" variante="contorno" disabled={pagina <= 1}>
          <Link
            href={hrefAnterior}
            aria-disabled={pagina <= 1}
            className={pagina <= 1 ? "pointer-events-none opacity-50" : undefined}
          >
            <ChevronLeft className="size-3.5" aria-hidden="true" />
            Anterior
          </Link>
        </Button>
        <Button asChild tamanho="pequeno" variante="contorno" disabled={pagina >= totalPaginas}>
          <Link
            href={hrefProxima}
            aria-disabled={pagina >= totalPaginas}
            className={pagina >= totalPaginas ? "pointer-events-none opacity-50" : undefined}
          >
            Próxima
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </footer>
  );
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaValida(busca.aba);
  const q = primeiro(busca.q).trim();
  const mes = primeiro(busca.mes).trim();
  const pageReq = Math.max(1, Number.parseInt(primeiro(busca.page) || "1", 10) || 1);
  await exigirEmpresa(slug);

  let controlesHeader: ReactNode = null;
  let kpis: ItemKpi[] = [];
  let corpo: ReactNode = null;
  let rodape: ReactNode = null;

  if (aba === "fpd") {
    const qs = new URLSearchParams({ page: String(pageReq), page_size: String(PAGE_SIZE) });
    if (mes) qs.set("mes", mes);
    if (q) qs.set("q", q);
    const resposta = await api<DashboardFpdDados>(slug, `/api/bonus-m10/dashboard-fpd/?${qs}`);
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const dados = resposta.dados;
    const faturas = Array.isArray(dados.faturas) ? dados.faturas : [];
    const total = typeof dados.total === "number" ? dados.total : faturas.length;
    const pagina = typeof dados.page === "number" ? dados.page : pageReq;
    const totalPaginas =
      typeof dados.total_pages === "number"
        ? dados.total_pages
        : Math.max(1, Math.ceil(total / PAGE_SIZE));

    kpis = [
      { id: "geradas", rotulo: "Faturas geradas", valor: dados.total_geradas ?? 0 },
      { id: "pagas", rotulo: "Pagas", valor: dados.total_pagas ?? 0, tom: "positivo" },
      {
        id: "aberto",
        rotulo: "Em aberto",
        valor: dados.total_aberto ?? 0,
        tom: (dados.total_aberto ?? 0) > 0 ? "alerta" : "neutro",
      },
      {
        id: "taxa",
        rotulo: "Taxa FPD",
        valor: `${dados.taxa_fpd ?? 0}%`,
        tom: (dados.taxa_fpd ?? 0) > 20 ? "negativo" : "marca",
      },
    ];

    controlesHeader = (
      <form action={`/t/${slug}/bonus-m10`} method="get" className="flex flex-wrap items-center gap-1.5">
        <input type="hidden" name="aba" value="fpd" />
        <input
          type="month"
          name="mes"
          defaultValue={mes}
          aria-label="Mês de vencimento"
          className="h-control-compact w-36 rounded-md border border-input bg-card px-2 text-xs"
        />
        <div className="relative w-40 sm:w-48">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Contrato ou cliente…"
            aria-label="Buscar fatura"
            className="h-control-compact pl-8"
          />
        </div>
        <Button type="submit" tamanho="pequeno" variante="contorno">
          Filtrar
        </Button>
      </form>
    );

    corpo = faturas.length === 0 ? (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Nenhuma fatura FPD encontrada para o período.
      </p>
    ) : (
      <>
        <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
          {faturas.map((f) => (
            <li key={f.id} className="rounded-lg border border-border bg-card p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{f.cliente_nome || "—"}</p>
                  <p className="font-mono text-xs text-muted-foreground">
                    {f.numero_contrato || `#${f.id}`} · {f.vendedor_nome || "—"}
                  </p>
                </div>
                <BadgeStatus tom={tomStatus(f.status)}>
                  {f.status_display || f.status || "—"}
                </BadgeStatus>
              </div>
              <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-border/60 pt-2 text-xs">
                <div>
                  <dt className="text-muted-foreground">Vencimento</dt>
                  <dd className="tabular-nums">{f.data_vencimento || "—"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Valor</dt>
                  <dd className="font-medium tabular-nums">{formatarMoeda(f.valor)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Pagamento</dt>
                  <dd className="tabular-nums">{f.data_pagamento || "—"}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ul>

        <AreaTabela className="hidden md:block">
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Contrato / Cliente</Th>
                <Th>Vendedor</Th>
                <Th className="w-28">Vencimento</Th>
                <Th className="w-28 text-right">Valor</Th>
                <Th className="w-28">Pagamento</Th>
                <Th className="w-28">Situação</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {faturas.map((f) => (
                <LinhaTabela key={f.id}>
                  <Td>
                    <span className="block font-medium">{f.cliente_nome || "—"}</span>
                    <span className="font-mono text-xs text-muted-foreground">
                      {f.numero_contrato || `#${f.id}`}
                    </span>
                  </Td>
                  <Td className="text-xs text-muted-foreground">{f.vendedor_nome || "—"}</Td>
                  <Td className="text-xs tabular-nums">{f.data_vencimento || "—"}</Td>
                  <Td className="text-right text-xs font-medium tabular-nums">
                    {formatarMoeda(f.valor)}
                  </Td>
                  <Td className="text-xs text-muted-foreground tabular-nums">
                    {f.data_pagamento || "—"}
                  </Td>
                  <Td>
                    <BadgeStatus tom={tomStatus(f.status)}>
                      {f.status_display || f.status || "—"}
                    </BadgeStatus>
                  </Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      </>
    );

    rodape = (
      <RodapePaginacao
        total={total}
        pagina={pagina}
        totalPaginas={totalPaginas}
        hrefAnterior={montarHref(slug, { aba: "fpd", mes, q, page: Math.max(1, pagina - 1) })}
        hrefProxima={montarHref(slug, {
          aba: "fpd",
          mes,
          q,
          page: Math.min(totalPaginas, pagina + 1),
        })}
      />
    );
  } else if (aba === "analise") {
    const logs = await api<{ logs?: LogFpdItem[]; results?: LogFpdItem[] } | LogFpdItem[]>(
      slug,
      "/api/bonus-m10/logs-fpd/",
    );
    if (!logs.ok) {
      if (logs.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (logs.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const itens = Array.isArray(logs.dados)
      ? logs.dados
      : ((logs.dados.logs ?? logs.dados.results ?? []) as LogFpdItem[]);

    kpis = [
      { id: "logs", rotulo: "Últimas importações FPD", valor: itens.length },
      {
        id: "sucesso",
        rotulo: "Concluídas",
        valor: itens.filter((l) => (l.status ?? "").toUpperCase() === "SUCESSO").length,
        tom: "positivo",
      },
    ];

    corpo = itens.length === 0 ? (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Nenhuma importação FPD registrada.
      </p>
    ) : (
      <AreaTabela>
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Arquivo</Th>
              <Th>Usuário</Th>
              <Th className="w-36">Iniciado em</Th>
              <Th className="w-32 text-right">Processadas</Th>
              <Th className="w-32 text-right">Não encontrados</Th>
              <Th className="w-28">Situação</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {itens.map((l) => (
              <LinhaTabela key={l.id}>
                <Td className="font-medium">{l.nome_arquivo || `Log #${l.id}`}</Td>
                <Td className="text-xs text-muted-foreground">{l.usuario_nome || "Sistema"}</Td>
                <Td className="text-xs text-muted-foreground tabular-nums">
                  {formatarDataHoraBr(l.iniciado_em)}
                </Td>
                <Td className="text-right text-xs tabular-nums">
                  {l.total_processadas ?? 0} / {l.total_linhas ?? 0}
                </Td>
                <Td className="text-right text-xs tabular-nums">
                  {l.total_contratos_nao_encontrados ?? 0}
                </Td>
                <Td>
                  <BadgeStatus tom={tomStatus(l.status)}>
                    {l.status_display || l.status || "—"}
                  </BadgeStatus>
                </Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>
    );
  } else {
    const safrasRes = await api<{ results?: SafraM10Item[] } | SafraM10Item[]>(
      slug,
      "/api/bonus-m10/safras/",
    );
    if (!safrasRes.ok) {
      if (safrasRes.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (safrasRes.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const safras = Array.isArray(safrasRes.dados)
      ? safrasRes.dados
      : ((safrasRes.dados.results ?? []) as SafraM10Item[]);

    const safraParam = primeiro(busca.safra);
    const safraId = safraParam || (safras[0]?.id != null ? String(safras[0].id) : "");

    const qs = new URLSearchParams({
      safra: safraId,
      page: String(pageReq),
      page_size: String(PAGE_SIZE),
    });
    if (q) qs.set("q", q);

    const dash = safraId
      ? await api<DashboardM10Dados>(slug, `/api/bonus-m10/dashboard-m10/?${qs.toString()}`)
      : null;
    const dadosDash = dash?.ok ? dash.dados : null;
    const contratos = Array.isArray(dadosDash?.contratos) ? dadosDash.contratos : [];

    controlesHeader = safras.length > 0 ? (
      <form action={`/t/${slug}/bonus-m10`} method="get" className="flex flex-wrap items-center gap-1.5">
        <select
          name="safra"
          defaultValue={safraId}
          aria-label="Selecionar safra"
          className="h-control-compact rounded-md border border-input bg-card px-2 text-xs font-medium"
        >
          {safras.map((s) => (
            <option key={s.id} value={String(s.id)}>
              {s.mes_referencia_formatado || s.mes_referencia || `Safra #${s.id}`}
            </option>
          ))}
        </select>
        <div className="relative w-40 sm:w-48">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Contrato, CPF ou cliente…"
            aria-label="Buscar contrato M-10"
            className="h-control-compact pl-8"
          />
        </div>
        <Button type="submit" tamanho="pequeno" variante="contorno">
          Filtrar
        </Button>
      </form>
    ) : null;

    if (dadosDash) {
      kpis = [
        { id: "total", rotulo: "Contratos", valor: dadosDash.total ?? 0 },
        { id: "ativos", rotulo: "Ativos", valor: dadosDash.ativos ?? 0, tom: "positivo" },
        { id: "confirmados", rotulo: "Confirmado", valor: dadosDash.confirmados ?? dadosDash.elegiveis ?? 0, tom: "marca" },
        { id: "potenciais", rotulo: "Potencial", valor: dadosDash.potenciais ?? 0, tom: "alerta" },
        { id: "nao_elegiveis", rotulo: "Não elegível", valor: dadosDash.nao_elegiveis ?? 0 },
        ...(dadosDash.pode_ver_valor_bonus
          ? [
              {
                id: "valor",
                rotulo: "Bônus previsto",
                valor: formatarMoeda(dadosDash.valor_total),
                tom: "positivo" as const,
              },
            ]
          : []),
        {
          id: "permanencia",
          rotulo: "Permanência",
          valor: `${dadosDash.taxa_permanencia ?? 0}%`,
          tom: (dadosDash.taxa_permanencia ?? 0) >= 80 ? "positivo" : "alerta",
        },
      ];
    } else {
      kpis = [{ id: "safras", rotulo: "Safras cadastradas", valor: safras.length }];
    }

    if (safras.length === 0) {
      corpo = (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhuma safra M-10 cadastrada nesta empresa.
        </p>
      );
    } else if (contratos.length === 0 && !q) {
      corpo = (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Safra</Th>
                <Th className="text-right">Instalados</Th>
                <Th className="text-right">Ativos</Th>
                <Th className="text-right">Elegíveis</Th>
                <Th className="text-right">Bônus previsto</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {safras.map((s) => (
                <LinhaTabela key={s.id}>
                  <Td className="font-medium">
                    <Link
                      href={montarHref(slug, { aba: "m10", safra: String(s.id) })}
                      className="underline-offset-4 hover:underline"
                    >
                      {s.mes_referencia_formatado || s.mes_referencia || `Safra #${s.id}`}
                    </Link>
                  </Td>
                  <Td className="text-right tabular-nums">{s.total_instalados ?? 0}</Td>
                  <Td className="text-right tabular-nums">{s.total_ativos ?? 0}</Td>
                  <Td className="text-right tabular-nums">{s.total_elegivel_bonus ?? 0}</Td>
                  <Td className="text-right font-medium tabular-nums">
                    {formatarMoeda(s.valor_bonus_total)}
                  </Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      );
    } else if (contratos.length === 0) {
      corpo = (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum contrato encontrado para “{q}”.
        </p>
      );
    } else {
      const total = typeof dadosDash?.total === "number" ? dadosDash.total : contratos.length;
      const pagina = typeof dadosDash?.page === "number" ? dadosDash.page : pageReq;
      const totalPaginas =
        typeof dadosDash?.total_pages === "number"
          ? dadosDash.total_pages
          : Math.max(1, Math.ceil(total / PAGE_SIZE));

      corpo = (
        <>
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
            {contratos.map((c) => (
              <li key={c.id} className="rounded-lg border border-border bg-card p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{c.cliente_nome || "—"}</p>
                    <p className="font-mono text-xs text-muted-foreground">
                      {c.numero_contrato || `#${c.id}`} · {c.vendedor_nome || "—"}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap justify-end gap-1">
                    <BadgeStatus tom={tomStatus(c.status)}>
                      {c.status_display || c.status || "—"}
                    </BadgeStatus>
                    {c.status_bonus_m10 || c.elegivel ? (
                      <BadgeStatus tom={tomBonusM10(c.status_bonus_m10 || (c.elegivel ? "CONFIRMADO" : ""))}>
                        {rotuloBonusM10(c.status_bonus_m10 || (c.elegivel ? "CONFIRMADO" : "NAO_ELEGIVEL"))}
                        {textoValorBonus(c.valor_bonus)}
                      </BadgeStatus>
                    ) : null}
                  </div>
                </div>
                <dl className="mt-2 grid grid-cols-3 gap-2 border-t border-border/60 pt-2 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Instalação</dt>
                    <dd className="tabular-nums">{c.data_instalacao || "—"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Faturas</dt>
                    <dd className="font-medium tabular-nums">
                      {c.faturas_pagas ?? 0}/{c.total_faturas ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">1ª Fatura / FPD</dt>
                    <dd className="truncate">
                      {c.status_fatura_fpd_display || "—"}
                      {c.data_vencimento_fpd && c.data_vencimento_fpd !== "-" ? (
                        <span className="block text-[11px] text-muted-foreground tabular-nums">
                          Venc. {c.data_vencimento_fpd}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>

          <AreaTabela className="hidden md:block">
            <TabelaOperacional>
              <CabecalhoTabela>
                <tr>
                  <Th>Contrato / Cliente</Th>
                  <Th>Vendedor</Th>
                  <Th className="w-28">Instalação</Th>
                  <Th className="w-24 text-center">Faturas</Th>
                  <Th className="w-36">1ª Fatura / FPD</Th>
                  <Th className="w-36">Situação</Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {contratos.map((c) => (
                  <LinhaTabela key={c.id}>
                    <Td>
                      <span className="block font-medium">{c.cliente_nome || "—"}</span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {c.numero_contrato || `#${c.id}`}
                      </span>
                    </Td>
                    <Td className="text-xs text-muted-foreground">{c.vendedor_nome || "—"}</Td>
                    <Td className="text-xs tabular-nums">{c.data_instalacao || "—"}</Td>
                    <Td className="text-center text-xs tabular-nums">
                      {c.faturas_pagas ?? 0}/{c.total_faturas ?? 0}
                    </Td>
                    <Td className="text-xs">
                      <span className="block">{c.status_fatura_fpd_display || "—"}</span>
                      {c.data_vencimento_fpd && c.data_vencimento_fpd !== "-" ? (
                        <span className="text-muted-foreground tabular-nums">
                          Venc. {c.data_vencimento_fpd}
                        </span>
                      ) : null}
                    </Td>
                    <Td>
                      <div className="flex flex-wrap items-center gap-1">
                        <BadgeStatus tom={tomStatus(c.status)}>
                          {c.status_display || c.status || "—"}
                        </BadgeStatus>
                        {c.status_bonus_m10 || c.elegivel ? (
                          <BadgeStatus tom={tomBonusM10(c.status_bonus_m10 || (c.elegivel ? "CONFIRMADO" : ""))}>
                            {rotuloBonusM10(c.status_bonus_m10 || (c.elegivel ? "CONFIRMADO" : "NAO_ELEGIVEL"))}
                            {textoValorBonus(c.valor_bonus)}
                          </BadgeStatus>
                        ) : null}
                      </div>
                    </Td>
                  </LinhaTabela>
                ))}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        </>
      );

      rodape = (
        <RodapePaginacao
          total={total}
          pagina={pagina}
          totalPaginas={totalPaginas}
          hrefAnterior={montarHref(slug, {
            aba: "m10",
            safra: safraId,
            q,
            page: Math.max(1, pagina - 1),
          })}
          hrefProxima={montarHref(slug, {
            aba: "m10",
            safra: safraId,
            q,
            page: Math.min(totalPaginas, pagina + 1),
          })}
        />
      );
    }
  }

  return (
    <div className={CASCA_OPERACAO}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-lg font-semibold tracking-tight">Bônus M10</h1>
          <nav aria-label="Seções Bônus M10" className="flex shrink-0 gap-1 overflow-x-auto">
            {ABAS.map(({ valor, rotulo }) => (
              <Link
                key={valor}
                href={montarHref(slug, { aba: valor })}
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
            ))}
          </nav>
        </div>
        {controlesHeader}
      </header>

      <FaixaKpis itens={kpis} />

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{corpo}</div>
      {rodape}
    </div>
  );
}

export default function PaginaBonusM10({
  params,
  searchParams,
}: {
  params: Parametros;
  searchParams: Busca;
}) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}
