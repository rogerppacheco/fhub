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
import { BotaoNovoComunicadoDrawer } from "@/components/informa/formularios";
import { Button } from "@/components/ui/button";
import { FaixaKpis, type ItemKpi } from "@/components/ui/faixa-kpis";
import { Input } from "@/components/ui/input";
import { chamarApi } from "@/lib/api";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { formatarDataBr } from "@/lib/datas";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Informa" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "comunicados" | "bot";

const PAGE_SIZE = 25;

type RespostaComunicados = {
  count?: number;
  next?: string | null;
  previous?: string | null;
  results?: Array<Record<string, unknown>>;
};

type EstatisticasBotDados = {
  periodo_dias?: number;
  totais?: { geral?: number; sem_vendedor?: number; com_vendedor?: number };
  comandos?: string[];
  por_comando?: Record<string, number>;
  por_vendedor?: Array<{
    vendedor_id?: number | null;
    vendedor_nome?: string;
    vendedor_username?: string;
    total?: number;
    comandos?: Record<string, number>;
  }>;
};

const ROTULO_STATUS: Record<string, { texto: string; tom: "positivo" | "alerta" | "negativo" | "neutro" }> = {
  ENVIADO: { texto: "Enviado", tom: "positivo" },
  PENDENTE: { texto: "Pendente", tom: "alerta" },
  ERRO: { texto: "Erro", tom: "negativo" },
  CANCELADO: { texto: "Cancelado", tom: "neutro" },
};

function primeiro(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

function hrefInforma(slug: string, params: { aba?: Aba; dias?: string; q?: string; page?: number }) {
  const sp = new URLSearchParams();
  if (params.aba === "bot") sp.set("aba", "bot");
  if (params.dias && params.dias !== "7") sp.set("dias", params.dias);
  if (params.q) sp.set("q", params.q);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  const qs = sp.toString();
  return qs ? `/t/${slug}/informa?${qs}` : `/t/${slug}/informa`;
}

function Shell({
  slug,
  aba,
  controles,
  children,
}: {
  slug: string;
  aba: Aba;
  controles?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={CASCA_OPERACAO}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-lg font-semibold tracking-tight">Informa</h1>
          <nav aria-label="Seções Informa" className="flex shrink-0 gap-1">
            {(
              [
                { valor: "comunicados", rotulo: "Comunicados" },
                { valor: "bot", rotulo: "Dashboard Bot" },
              ] as const
            ).map(({ valor, rotulo }) => (
              <Link
                key={valor}
                href={hrefInforma(slug, { aba: valor })}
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
        {controles ? (
          <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">{controles}</div>
        ) : null}
      </header>
      {children}
    </div>
  );
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba: Aba = primeiro(busca.aba) === "bot" ? "bot" : "comunicados";
  const diasRaw = primeiro(busca.dias);
  const dias = diasRaw === "30" || diasRaw === "14" ? diasRaw : "7";
  const q = primeiro(busca.q).trim();
  const pageReq = Math.max(1, Number.parseInt(primeiro(busca.page) || "1", 10) || 1);

  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  if (aba === "bot") {
    const resposta = await chamarApi<EstatisticasBotDados>(
      `/api/crm/estatisticas-bot/?dias=${dias}`,
      { token, empresa: slug },
    );
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }

    const dados = resposta.dados || {};
    const totais = dados.totais || {};
    const vendedores = Array.isArray(dados.por_vendedor) ? dados.por_vendedor : [];
    const comandosAtivos = Object.entries(dados.por_comando || {})
      .filter(([, qtd]) => qtd > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    const kpis: ItemKpi[] = [
      { id: "geral", rotulo: "Envios no período", valor: totais.geral ?? 0, tom: "marca" },
      { id: "com_vend", rotulo: "Com vendedor", valor: totais.com_vendedor ?? 0, tom: "positivo" },
      { id: "sem_vend", rotulo: "Sem vínculo", valor: totais.sem_vendedor ?? 0, tom: "neutro" },
      ...comandosAtivos.map(([cmd, qtd]) => ({
        id: `cmd_${cmd}`,
        rotulo: cmd,
        valor: qtd,
      })),
    ];

    return (
      <Shell
        slug={slug}
        aba={aba}
        controles={
          <div className="flex items-center gap-1">
            {(["7", "14", "30"] as const).map((d) => (
              <Link
                key={d}
                href={hrefInforma(slug, { aba: "bot", dias: d })}
                className={cn(
                  "inline-flex h-control-compact items-center rounded-md border px-2.5 text-xs font-medium",
                  dias === d
                    ? "border-foreground bg-muted text-foreground"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {d} dias
              </Link>
            ))}
          </div>
        }
      >
        <FaixaKpis itens={kpis} />

        {vendedores.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Nenhuma interação do bot nos últimos {dias} dias.
          </p>
        ) : (
          <>
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
              {vendedores.map((v, i) => (
                <li
                  key={String(v.vendedor_id ?? i)}
                  className="rounded-lg border border-border bg-card p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{v.vendedor_nome || "—"}</p>
                      <p className="text-xs text-muted-foreground">{v.vendedor_username || "—"}</p>
                    </div>
                    <BadgeStatus tom="marca">{v.total ?? 0} envios</BadgeStatus>
                  </div>
                </li>
              ))}
            </ul>

            <AreaTabela className="hidden md:block">
              <TabelaOperacional>
                <CabecalhoTabela>
                  <tr>
                    <Th>Vendedor</Th>
                    <Th className="w-40">Usuário</Th>
                    <Th className="w-28 text-right">Envios</Th>
                  </tr>
                </CabecalhoTabela>
                <tbody>
                  {vendedores.map((v, i) => (
                    <LinhaTabela key={String(v.vendedor_id ?? i)}>
                      <Td className="font-medium">{v.vendedor_nome || "—"}</Td>
                      <Td className="font-mono text-xs text-muted-foreground">
                        {v.vendedor_username || "—"}
                      </Td>
                      <Td className="text-right font-medium tabular-nums">{v.total ?? 0}</Td>
                    </LinhaTabela>
                  ))}
                </tbody>
              </TabelaOperacional>
            </AreaTabela>
          </>
        )}
      </Shell>
    );
  }

  const apiQs = new URLSearchParams({
    page: String(pageReq),
    page_size: String(PAGE_SIZE),
  });
  if (q) apiQs.set("q", q);

  const resposta = await chamarApi<RespostaComunicados | Array<Record<string, unknown>>>(
    `/api/crm/comunicados/?${apiQs.toString()}`,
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
  const temAnterior = !Array.isArray(dados) ? Boolean(dados.previous) : pageReq > 1;
  const temProxima = !Array.isArray(dados) ? Boolean(dados.next) : false;
  const inicioFaixa = total > 0 ? (pageReq - 1) * PAGE_SIZE + 1 : 0;
  const fimFaixa = Math.min(total, pageReq * PAGE_SIZE);

  return (
    <Shell
      slug={slug}
      aba={aba}
      controles={
        <>
          <form
            action={`/t/${slug}/informa`}
            method="get"
            className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial"
          >
            <div className="relative min-w-0 flex-1 sm:w-52 sm:flex-initial">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Buscar…"
                aria-label="Buscar comunicado"
                className="h-control-compact pl-8"
              />
            </div>
            <Button type="submit" tamanho="pequeno" variante="contorno">
              Filtrar
            </Button>
          </form>
          <BotaoNovoComunicadoDrawer slug={slug} />
        </>
      }
    >
      {itens.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-10 text-center text-sm text-muted-foreground">
          {q ? `Nenhum comunicado encontrado para “${q}”.` : "Nenhum comunicado programado."}
        </div>
      ) : (
        <>
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
            {itens.map((obj, i) => {
              const stKey = String(obj.status ?? "").toUpperCase();
              const st = ROTULO_STATUS[stKey] ?? { texto: String(obj.status ?? "—"), tom: "neutro" as const };
              const dataProg = obj.data_programada
                ? `${formatarDataBr(String(obj.data_programada))} ${String(obj.hora_programada ?? "").slice(0, 5)}`.trim()
                : "—";
              return (
                <li
                  key={String(obj.id ?? i)}
                  className="rounded-lg border border-border bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {String(obj.titulo ?? `Comunicado #${obj.id ?? i + 1}`)}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {String(obj.filtros_resumo ?? obj.perfil_destino ?? "Todos")}
                      </p>
                    </div>
                    <BadgeStatus tom={st.tom}>{st.texto}</BadgeStatus>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-2 text-xs text-muted-foreground">
                    <span>Programado: {dataProg}</span>
                    <span>{String(obj.criado_por_nome ?? "—")}</span>
                  </div>
                </li>
              );
            })}
          </ul>

          <AreaTabela className="hidden md:block">
            <TabelaOperacional>
              <CabecalhoTabela>
                <tr>
                  <Th>Comunicado</Th>
                  <Th className="w-56">Público / Canal</Th>
                  <Th className="w-36">Programado</Th>
                  <Th className="w-28">Situação</Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {itens.map((obj, i) => {
                  const stKey = String(obj.status ?? "").toUpperCase();
                  const st = ROTULO_STATUS[stKey] ?? {
                    texto: String(obj.status ?? "—"),
                    tom: "neutro" as const,
                  };
                  const dataProg = obj.data_programada
                    ? `${formatarDataBr(String(obj.data_programada))} ${String(obj.hora_programada ?? "").slice(0, 5)}`.trim()
                    : "—";
                  return (
                    <LinhaTabela key={String(obj.id ?? i)}>
                      <Td>
                        <span className="block max-w-md truncate font-medium">
                          {String(obj.titulo ?? `Comunicado #${obj.id ?? i + 1}`)}
                        </span>
                        {obj.mensagem ? (
                          <span className="block max-w-md truncate text-xs text-muted-foreground">
                            {String(obj.mensagem)}
                          </span>
                        ) : null}
                      </Td>
                      <Td className="text-xs text-muted-foreground">
                        {String(obj.filtros_resumo ?? obj.perfil_destino ?? "Todos")}
                      </Td>
                      <Td className="text-xs text-muted-foreground tabular-nums">{dataProg}</Td>
                      <Td>
                        <BadgeStatus tom={st.tom}>{st.texto}</BadgeStatus>
                      </Td>
                    </LinhaTabela>
                  );
                })}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        </>
      )}

      {total > 0 ? (
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Mostrando {inicioFaixa}–{fimFaixa} de {total} · pág. {pageReq}/{totalPaginas}
          </span>
          <div className="flex items-center gap-1.5">
            <Button asChild tamanho="pequeno" variante="contorno" disabled={!temAnterior}>
              <Link
                href={hrefInforma(slug, { aba: "comunicados", q, page: Math.max(1, pageReq - 1) })}
                aria-disabled={!temAnterior}
                className={!temAnterior ? "pointer-events-none opacity-50" : undefined}
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Anterior
              </Link>
            </Button>
            <Button asChild tamanho="pequeno" variante="contorno" disabled={!temProxima}>
              <Link
                href={hrefInforma(slug, { aba: "comunicados", q, page: pageReq + 1 })}
                aria-disabled={!temProxima}
                className={!temProxima ? "pointer-events-none opacity-50" : undefined}
              >
                Próxima
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </footer>
      ) : null}
    </Shell>
  );
}

export default function PaginaInforma({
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
