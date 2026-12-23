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
import { AcoesCdoi, BotaoNovaCdoiDrawer } from "@/components/vertical/formularios";
import { chamarApi } from "@/lib/api";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Vertical" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "dashboard" | "lista" | "cnpj" | "config";

const PAGE_SIZE = 25;

type DashboardCdoiDados = {
  total_acionamentos?: number;
  total_hps?: number;
  total_prevenda?: number;
  vendas_realizadas?: number;
  por_status?: Array<{ status?: string; qtd?: number }>;
};

type RespostaPaginada = {
  results?: Array<Record<string, unknown>>;
  total?: number;
  count?: number;
  page?: number;
  total_pages?: number;
  next?: string | null;
  previous?: string | null;
};

const ROTULO_STATUS_CDOI: Record<string, string> = {
  PENDENTE: "Pendente",
  EM_ANALISE: "Em análise",
  APROVADO: "Aprovado",
  VIABILIDADE: "Viabilidade",
  CONCLUIDO: "Concluído",
  REPROVADO: "Reprovado",
  CANCELADO: "Cancelado",
};

function primeiro(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

function hrefVertical(
  slug: string,
  params: { aba?: Aba; q?: string; uf?: string; municipio?: string; page?: number },
) {
  const sp = new URLSearchParams();
  if (params.aba && params.aba !== "dashboard") sp.set("aba", params.aba);
  if (params.q) sp.set("q", params.q);
  if (params.uf) sp.set("uf", params.uf);
  if (params.municipio) sp.set("municipio", params.municipio);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  const qs = sp.toString();
  return qs ? `/t/${slug}/vertical?${qs}` : `/t/${slug}/vertical`;
}

function Rodape({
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

function Shell({
  slug,
  aba,
  abrirNova,
  controles,
  children,
}: {
  slug: string;
  aba: Aba;
  abrirNova?: boolean;
  controles?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={CASCA_OPERACAO}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-lg font-semibold tracking-tight">Vertical</h1>
          <nav aria-label="Seções Vertical" className="flex shrink-0 gap-1 overflow-x-auto">
            {(
              [
                { valor: "dashboard", rotulo: "Dashboard" },
                { valor: "lista", rotulo: "Acionamentos" },
                { valor: "cnpj", rotulo: "CNPJ" },
                { valor: "config", rotulo: "Configuração" },
              ] as const
            ).map(({ valor, rotulo }) => (
              <Link
                key={valor}
                href={hrefVertical(slug, { aba: valor })}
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

        <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
          {controles}
          <BotaoNovaCdoiDrawer slug={slug} abertoInicial={abrirNova} />
        </div>
      </header>
      {children}
    </div>
  );
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = primeiro(busca.aba);
  const abrirNova = abaRaw === "nova";
  const aba: Aba =
    abaRaw === "lista"
      ? "lista"
      : abaRaw === "cnpj"
        ? "cnpj"
        : abaRaw === "config"
          ? "config"
          : "dashboard";

  const q = primeiro(busca.q).trim();
  const uf = primeiro(busca.uf).trim().toUpperCase().slice(0, 2);
  const municipio = primeiro(busca.municipio).trim();
  const pageReq = Math.max(1, Number.parseInt(primeiro(busca.page) || "1", 10) || 1);

  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  if (aba === "dashboard") {
    const resposta = await chamarApi<DashboardCdoiDados>("/api/crm/cdoi/dashboard/", {
      token,
      empresa: slug,
    });
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const d = resposta.dados || {};
    const porStatus = Array.isArray(d.por_status) ? d.por_status : [];
    const kpis: ItemKpi[] = [
      { id: "acionamentos", rotulo: "Acionamentos", valor: d.total_acionamentos ?? 0, tom: "marca" },
      { id: "hps", rotulo: "Total HPs", valor: d.total_hps ?? 0 },
      { id: "prevenda", rotulo: "Pré-venda mínima", valor: d.total_prevenda ?? 0, tom: "alerta" },
      { id: "vendas", rotulo: "Vendas realizadas", valor: d.vendas_realizadas ?? 0, tom: "positivo" },
    ];

    return (
      <Shell slug={slug} aba={aba} abrirNova={abrirNova}>
        <FaixaKpis itens={kpis} />

        {porStatus.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Nenhum acionamento CDOI registrado até o momento.
          </div>
        ) : (
          <>
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
              {porStatus.map((row, i) => {
                const cod = String(row.status ?? "");
                return (
                  <li
                    key={`${cod}-${i}`}
                    className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2.5"
                  >
                    <span className="text-sm font-medium">
                      {ROTULO_STATUS_CDOI[cod] ?? (cod.replaceAll("_", " ") || "—")}
                    </span>
                    <BadgeStatus tom="marca">{row.qtd ?? 0}</BadgeStatus>
                  </li>
                );
              })}
            </ul>

            <AreaTabela className="hidden md:block">
              <TabelaOperacional>
                <CabecalhoTabela>
                  <tr>
                    <Th>Etapa / Status</Th>
                    <Th className="w-32 text-right">Acionamentos</Th>
                  </tr>
                </CabecalhoTabela>
                <tbody>
                  {porStatus.map((row, i) => {
                    const cod = String(row.status ?? "");
                    return (
                      <LinhaTabela key={`${cod}-${i}`}>
                        <Td className="font-medium">
                          {ROTULO_STATUS_CDOI[cod] ?? (cod.replaceAll("_", " ") || "—")}
                        </Td>
                        <Td className="text-right font-medium tabular-nums">{row.qtd ?? 0}</Td>
                      </LinhaTabela>
                    );
                  })}
                </tbody>
              </TabelaOperacional>
            </AreaTabela>
          </>
        )}
      </Shell>
    );
  }

  if (aba === "config") {
    const resposta = await chamarApi<RespostaPaginada | Array<Record<string, unknown>>>(
      `/api/regras-automacao/?page=${pageReq}&page_size=${PAGE_SIZE}`,
      { token, empresa: slug },
    );
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const dados = resposta.dados;
    const itens = Array.isArray(dados)
      ? dados
      : ((dados.results ?? []) as Array<Record<string, unknown>>);
    const total =
      !Array.isArray(dados) && typeof dados.count === "number" ? dados.count : itens.length;
    const totalPaginas = Math.max(1, Math.ceil(total / PAGE_SIZE));

    return (
      <Shell slug={slug} aba={aba}>
        {itens.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Nenhuma regra de automação cadastrada.
          </div>
        ) : (
          <>
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
              {itens.map((o, i) => (
                <li
                  key={String(o.id ?? i)}
                  className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card p-3"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">
                      {String(o.nome ?? o.titulo ?? `Regra #${o.id}`)}
                    </p>
                    <p className="text-xs text-muted-foreground">{String(o.tipo ?? "—")}</p>
                  </div>
                  <BadgeStatus tom={o.ativo === false ? "neutro" : "positivo"}>
                    {o.ativo === false ? "Inativa" : "Ativa"}
                  </BadgeStatus>
                </li>
              ))}
            </ul>

            <AreaTabela className="hidden md:block">
              <TabelaOperacional>
                <CabecalhoTabela>
                  <tr>
                    <Th>Regra de automação</Th>
                    <Th className="w-40">Tipo</Th>
                    <Th className="w-28">Situação</Th>
                  </tr>
                </CabecalhoTabela>
                <tbody>
                  {itens.map((o, i) => (
                    <LinhaTabela key={String(o.id ?? i)}>
                      <Td className="font-medium">
                        {String(o.nome ?? o.titulo ?? `Regra #${o.id}`)}
                      </Td>
                      <Td className="text-xs text-muted-foreground">{String(o.tipo ?? "—")}</Td>
                      <Td>
                        <BadgeStatus tom={o.ativo === false ? "neutro" : "positivo"}>
                          {o.ativo === false ? "Inativa" : "Ativa"}
                        </BadgeStatus>
                      </Td>
                    </LinhaTabela>
                  ))}
                </tbody>
              </TabelaOperacional>
            </AreaTabela>
          </>
        )}
        <Rodape
          total={total}
          pagina={pageReq}
          totalPaginas={totalPaginas}
          hrefAnterior={hrefVertical(slug, { aba: "config", page: Math.max(1, pageReq - 1) })}
          hrefProxima={hrefVertical(slug, { aba: "config", page: Math.min(totalPaginas, pageReq + 1) })}
        />
      </Shell>
    );
  }

  if (aba === "cnpj") {
    const qs = new URLSearchParams({
      page: String(pageReq),
      limit: String(PAGE_SIZE),
    });
    if (uf) qs.set("uf", uf);
    if (municipio) qs.set("codigo_municipio", municipio);

    const resposta = await chamarApi<RespostaPaginada | Array<Record<string, unknown>>>(
      `/api/crm/cdoi/cnpj-estabelecimentos/?${qs.toString()}`,
      { token, empresa: slug, tempoLimiteMs: 60_000 },
    );

    const dados = resposta.ok ? resposta.dados : null;
    const itens = Array.isArray(dados)
      ? dados
      : ((dados?.results ?? []) as Array<Record<string, unknown>>);
    const total =
      dados && !Array.isArray(dados) && typeof dados.total === "number"
        ? dados.total
        : itens.length;
    const totalPaginas = Math.max(1, Math.ceil(total / PAGE_SIZE));

    return (
      <Shell
        slug={slug}
        aba={aba}
        controles={
          <form action={`/t/${slug}/vertical`} method="get" className="flex flex-wrap items-center gap-1.5">
            <input type="hidden" name="aba" value="cnpj" />
            <Input
              name="uf"
              defaultValue={uf}
              placeholder="UF"
              maxLength={2}
              aria-label="Filtrar por UF"
              className="h-control-compact w-16 uppercase"
            />
            <Input
              name="municipio"
              defaultValue={municipio}
              placeholder="Cód. município"
              aria-label="Código do município"
              className="h-control-compact w-32"
            />
            <Button type="submit" tamanho="pequeno" variante="contorno">
              Filtrar
            </Button>
          </form>
        }
      >
        {!resposta.ok ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            API CNPJ indisponível ({resposta.status}). Importe a base em Importações → CNPJ.
          </p>
        ) : itens.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Nenhum estabelecimento encontrado para os filtros informados.
          </p>
        ) : (
          <>
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
              {itens.map((o, i) => (
                <li
                  key={String(o.cnpj ?? o.id ?? i)}
                  className="rounded-lg border border-border bg-card p-3"
                >
                  <p className="truncate text-sm font-medium">
                    {String(o.nome_fantasia || o.razao_social || o.cnpj || `CNPJ #${i + 1}`)}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">{String(o.cnpj || "—")}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {[o.bairro, o.nome_municipio, o.uf].filter(Boolean).map(String).join(" · ") || "—"}
                  </p>
                </li>
              ))}
            </ul>

            <AreaTabela className="hidden md:block">
              <TabelaOperacional>
                <CabecalhoTabela>
                  <tr>
                    <Th>Estabelecimento</Th>
                    <Th className="w-40">CNPJ</Th>
                    <Th>Localidade</Th>
                    <Th className="w-36">Viabilidade</Th>
                  </tr>
                </CabecalhoTabela>
                <tbody>
                  {itens.map((o, i) => (
                    <LinhaTabela key={String(o.cnpj ?? o.id ?? i)}>
                      <Td className="font-medium">
                        {String(o.nome_fantasia || o.razao_social || o.cnpj || `CNPJ #${i + 1}`)}
                      </Td>
                      <Td className="font-mono text-xs text-muted-foreground">
                        {String(o.cnpj || "—")}
                      </Td>
                      <Td className="text-xs text-muted-foreground">
                        {[o.bairro, o.nome_municipio, o.uf].filter(Boolean).map(String).join(" · ") || "—"}
                      </Td>
                      <Td>
                        <BadgeStatus>{String(o.retorno_viabilidade || "—")}</BadgeStatus>
                      </Td>
                    </LinhaTabela>
                  ))}
                </tbody>
              </TabelaOperacional>
            </AreaTabela>
          </>
        )}
        <Rodape
          total={total}
          pagina={pageReq}
          totalPaginas={totalPaginas}
          hrefAnterior={hrefVertical(slug, {
            aba: "cnpj",
            uf,
            municipio,
            page: Math.max(1, pageReq - 1),
          })}
          hrefProxima={hrefVertical(slug, {
            aba: "cnpj",
            uf,
            municipio,
            page: Math.min(totalPaginas, pageReq + 1),
          })}
        />
      </Shell>
    );
  }

  // Aba lista (Acionamentos)
  const apiQs = new URLSearchParams({
    page: String(pageReq),
    page_size: String(PAGE_SIZE),
  });
  if (q) apiQs.set("q", q);

  const resposta = await chamarApi<RespostaPaginada | Array<Record<string, unknown>>>(
    `/api/crm/cdoi/listar/?${apiQs.toString()}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const dados = resposta.dados;
  const itens = Array.isArray(dados)
    ? dados
    : ((dados.results ?? []) as Array<Record<string, unknown>>);
  const total =
    !Array.isArray(dados) && typeof dados.total === "number" ? dados.total : itens.length;
  const pagina =
    !Array.isArray(dados) && typeof dados.page === "number" ? dados.page : pageReq;
  const totalPaginas =
    !Array.isArray(dados) && typeof dados.total_pages === "number"
      ? dados.total_pages
      : Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <Shell
      slug={slug}
      aba={aba}
      controles={
        <form
          action={`/t/${slug}/vertical`}
          method="get"
          className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial"
        >
          <input type="hidden" name="aba" value="lista" />
          <div className="relative min-w-0 flex-1 sm:w-48 sm:flex-initial">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="Buscar…"
              aria-label="Buscar acionamento"
              className="h-control-compact pl-8"
            />
          </div>
          <Button type="submit" tamanho="pequeno" variante="contorno">
            Filtrar
          </Button>
        </form>
      }
    >
      {itens.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {q ? `Nenhum acionamento encontrado para “${q}”.` : "Nenhuma solicitação CDOI."}
        </div>
      ) : (
        <>
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
            {itens.map((obj, i) => {
              const nome = String(obj.nome ?? obj.nome_condominio ?? `CDOI #${obj.id ?? i + 1}`);
              return (
                <li
                  key={String(obj.id ?? i)}
                  className="rounded-lg border border-border bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{nome}</p>
                      <p className="text-xs text-muted-foreground">
                        {String(obj.cidade ?? "—")} · {String(obj.data ?? "—")}
                      </p>
                    </div>
                    {obj.id != null ? (
                      <AcoesCdoi slug={slug} id={String(obj.id)} nome={nome} />
                    ) : null}
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-2 text-xs">
                    <BadgeStatus>{String(obj.status ?? "—")}</BadgeStatus>
                    <span className="text-muted-foreground tabular-nums">
                      HPs: {String(obj.total_hps ?? 0)} · Pré-venda: {String(obj.prevenda ?? 0)}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <AreaTabela className="hidden md:block">
            <TabelaOperacional>
              <CabecalhoTabela>
                <tr>
                  <Th>Condomínio</Th>
                  <Th className="w-40">Cidade</Th>
                  <Th className="w-24 text-right">HPs</Th>
                  <Th className="w-28">Data</Th>
                  <Th className="w-32">Status</Th>
                  <Th className="w-16 text-right">
                    <span className="sr-only">Ações</span>
                  </Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {itens.map((obj, i) => {
                  const nome = String(
                    obj.nome ?? obj.nome_condominio ?? `CDOI #${obj.id ?? i + 1}`,
                  );
                  return (
                    <LinhaTabela key={String(obj.id ?? i)}>
                      <Td>
                        <span className="block font-medium">{nome}</span>
                        {obj.nome_sindico ? (
                          <span className="text-xs text-muted-foreground">
                            Síndico: {String(obj.nome_sindico)}
                          </span>
                        ) : null}
                      </Td>
                      <Td className="text-xs text-muted-foreground">{String(obj.cidade ?? "—")}</Td>
                      <Td className="text-right text-xs tabular-nums">
                        {String(obj.total_hps ?? 0)}
                      </Td>
                      <Td className="text-xs text-muted-foreground tabular-nums">
                        {String(obj.data ?? "—")}
                      </Td>
                      <Td>
                        <BadgeStatus>{String(obj.status ?? "—")}</BadgeStatus>
                      </Td>
                      <Td>
                        {obj.id != null ? (
                          <AcoesCdoi slug={slug} id={String(obj.id)} nome={nome} />
                        ) : null}
                      </Td>
                    </LinhaTabela>
                  );
                })}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        </>
      )}

      <Rodape
        total={total}
        pagina={pagina}
        totalPaginas={totalPaginas}
        hrefAnterior={hrefVertical(slug, { aba: "lista", q, page: Math.max(1, pagina - 1) })}
        hrefProxima={hrefVertical(slug, { aba: "lista", q, page: Math.min(totalPaginas, pagina + 1) })}
      />
    </Shell>
  );
}

export default function PaginaVertical({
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
