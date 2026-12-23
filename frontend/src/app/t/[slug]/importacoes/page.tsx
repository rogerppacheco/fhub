import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense, type ReactNode } from "react";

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
import {
  AcoesLogOsab,
  BarraFiltrosImportacoes,
  BotaoNovaImportacao,
} from "@/components/importacoes/form-upload";
import { chamarApi } from "@/lib/api";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Importações" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

const TIPOS = [
  { valor: "osab", rotulo: "OSAB", logs: "/api/crm/logs-osab/", paginacaoServer: true },
  { valor: "fpd", rotulo: "FPD", logs: "/api/bonus-m10/logs-importacao-fpd/", paginacaoServer: true },
  { valor: "dfv", rotulo: "DFV", logs: "/api/crm/logs-dfv/", paginacaoServer: false },
  { valor: "gdp", rotulo: "GDP", logs: "/api/crm/logs-importacao-gdp/", paginacaoServer: false },
  { valor: "mapa", rotulo: "Mapa/KML", logs: "", paginacaoServer: false },
  { valor: "churn", rotulo: "Churn", logs: "/api/bonus-m10/logs-importacao-churn/", paginacaoServer: false },
  { valor: "ciclo", rotulo: "Ciclo pagamento", logs: "", paginacaoServer: false },
  { valor: "legado", rotulo: "Legado", logs: "/api/crm/logs-legado/", paginacaoServer: false },
  { valor: "agendamento", rotulo: "Agendamento", logs: "/api/crm/logs-agendamento/", paginacaoServer: false },
  { valor: "recompra", rotulo: "Recompra", logs: "/api/crm/logs-recompra/", paginacaoServer: false },
  { valor: "cnpj", rotulo: "CNPJ", logs: "/api/crm/logs-importacao-cnpj/", paginacaoServer: false },
] as const;

const VALIDACOES = [
  { valor: "fpd", rotulo: "FPD" },
  { valor: "osab", rotulo: "OSAB" },
  { valor: "agendamento", rotulo: "Agendamento" },
  { valor: "legado", rotulo: "Legado" },
  { valor: "dfv", rotulo: "DFV" },
  { valor: "recompra", rotulo: "Recompra" },
  { valor: "churn", rotulo: "Churn" },
] as const;

const POR_PAGINA = 25;

type Tipo = (typeof TIPOS)[number]["valor"];
type Aba = "processos" | "validacoes";

function texto(v: string | string[] | undefined): string {
  return String(Array.isArray(v) ? (v[0] ?? "") : (v ?? "")).trim();
}

function tipoValido(v: unknown): Tipo {
  const s = Array.isArray(v) ? v[0] : v;
  if (TIPOS.some((t) => t.valor === s)) return s as Tipo;
  return "osab";
}

function tomStatusLog(status: string): "positivo" | "negativo" | "alerta" | "neutro" {
  const s = status.toUpperCase();
  if (s === "SUCESSO" || s === "CONCLUIDO") return "positivo";
  if (s === "ERRO" || s === "FALHA") return "negativo";
  if (s === "PROCESSANDO" || s === "PARCIAL" || s === "PENDENTE" || s === "REVERTIDO") {
    return "alerta";
  }
  return "neutro";
}

function formatarDataLog(raw: unknown): string {
  const s = String(raw ?? "").trim();
  if (!s) return "—";
  const dt = new Date(s);
  if (Number.isNaN(dt.getTime())) return s;
  return dt.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba: Aba = texto(busca.aba) === "validacoes" ? "validacoes" : "processos";
  const tipo = tipoValido(busca.tipo);
  const statusFiltro = texto(busca.status).toUpperCase();
  const qFiltro = texto(busca.q);
  const paginaRaw = Number.parseInt(texto(busca.page), 10);
  const paginaSolicitada = Number.isFinite(paginaRaw) && paginaRaw > 0 ? paginaRaw : 1;

  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  if (aba === "validacoes") {
    return (
      <Shell slug={slug} aba={aba} tipo={tipo}>
        <BarraFiltrosImportacoes
          slug={slug}
          aba={aba}
          tipo={tipo}
          statusAtual=""
          buscaAtual=""
          total={VALIDACOES.length}
          tipos={VALIDACOES}
        />
        <div className="grid gap-2 overflow-y-auto sm:grid-cols-2 lg:grid-cols-3">
          {VALIDACOES.map((v) => (
            <Link
              key={v.valor}
              href={`/t/${slug}/importacoes?tipo=${v.valor}`}
              className={cn(
                "rounded-lg border p-3 text-sm transition-colors",
                tipo === v.valor
                  ? "border-primary bg-card"
                  : "border-border bg-card hover:border-foreground/40",
              )}
            >
              <p className="font-medium">Validação {v.rotulo}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                Abrir histórico, logs detalhados e upload do processo {v.rotulo}.
              </p>
            </Link>
          ))}
        </div>
      </Shell>
    );
  }

  const conf = TIPOS.find((t) => t.valor === tipo)!;
  let logs: Array<Record<string, unknown>> = [];
  let total = 0;
  let paginaAtual = paginaSolicitada;
  let totalPaginas = 1;

  if (conf.logs) {
    const qs = new URLSearchParams();
    if (conf.paginacaoServer) {
      qs.set("page", String(paginaSolicitada));
      qs.set("limit", String(POR_PAGINA));
      if (statusFiltro) qs.set("status", statusFiltro);
      if (qFiltro) qs.set("search", qFiltro);
    }
    const url = qs.toString() ? `${conf.logs}?${qs.toString()}` : conf.logs;
    const resposta = await chamarApi<
      | {
          logs?: unknown[];
          results?: unknown[];
          total?: number;
          count?: number;
          page?: number;
          total_pages?: number;
        }
      | unknown[]
    >(url, {
      token,
      empresa: slug,
      tempoLimiteMs: 60_000,
    });

    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    } else {
      const dados = resposta.dados;
      const listaBruta: Array<Record<string, unknown>> = Array.isArray(dados)
        ? (dados as Array<Record<string, unknown>>)
        : (((dados.logs ?? dados.results) || []) as Array<Record<string, unknown>>);

      const temMetaServer =
        !Array.isArray(dados) &&
        (typeof dados.total === "number" || typeof dados.count === "number");

      if (conf.paginacaoServer && temMetaServer && !Array.isArray(dados)) {
        logs = listaBruta;
        total = Number(dados.total ?? dados.count ?? listaBruta.length);
        totalPaginas = Math.max(1, Number(dados.total_pages ?? Math.ceil(total / POR_PAGINA)));
        paginaAtual = Math.min(Number(dados.page ?? paginaSolicitada), totalPaginas);
      } else {
        // Filtragem e paginação completa sem truncamento silencioso
        const termo = qFiltro.toLowerCase();
        const filtrados = listaBruta.filter((obj) => {
          if (statusFiltro && String(obj.status ?? "").toUpperCase() !== statusFiltro) {
            return false;
          }
          if (termo) {
            const nome = String(obj.nome_arquivo ?? obj.arquivo ?? "").toLowerCase();
            if (!nome.includes(termo)) return false;
          }
          return true;
        });
        total = filtrados.length;
        totalPaginas = Math.max(1, Math.ceil(total / POR_PAGINA));
        paginaAtual = Math.min(paginaSolicitada, totalPaginas);
        const inicio = (paginaAtual - 1) * POR_PAGINA;
        logs = filtrados.slice(inicio, inicio + POR_PAGINA);
      }
    }
  }

  const hrefPagina = (p: number) => {
    const sp = new URLSearchParams({ tipo });
    if (statusFiltro) sp.set("status", statusFiltro);
    if (qFiltro) sp.set("q", qFiltro);
    if (p > 1) sp.set("page", String(p));
    return `/t/${slug}/importacoes?${sp.toString()}`;
  };

  const inicioVisivel = total === 0 ? 0 : (paginaAtual - 1) * POR_PAGINA + 1;
  const fimVisivel = total === 0 ? 0 : Math.min(total, inicioVisivel + logs.length - 1);

  return (
    <Shell slug={slug} aba={aba} tipo={tipo}>
      <BarraFiltrosImportacoes
        slug={slug}
        aba={aba}
        tipo={tipo}
        statusAtual={statusFiltro}
        buscaAtual={qFiltro}
        total={total}
        tipos={TIPOS}
      />

      <div className="flex min-h-0 flex-1 flex-col gap-2">
        {logs.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {conf.logs
              ? statusFiltro || qFiltro
                ? "Nenhum log encontrado para os filtros aplicados."
                : `Nenhum log registrado para ${conf.rotulo} ainda. Clique em “Nova importação” para enviar um arquivo.`
              : `O tipo ${conf.rotulo} não possui lista dedicada de logs; o resultado aparece ao concluir o envio em “Nova importação”.`}
          </p>
        ) : (
          <>
            {/* Desktop (>= md): Tabela fixa com sticky thead */}
            <AreaTabela className="hidden md:block">
              <TabelaOperacional className="min-w-0 table-fixed">
                <CabecalhoTabela>
                  <tr>
                    <Th className={tipo === "osab" ? "w-[44%]" : "w-[56%]"}>Arquivo ({conf.rotulo})</Th>
                    <Th className="w-[16%]">Status</Th>
                    <Th className="w-[22%]">Início</Th>
                    {tipo === "osab" ? <Th className="w-[18%] text-right">Ações</Th> : null}
                  </tr>
                </CabecalhoTabela>
                <tbody>
                  {logs.map((obj, i) => {
                    const statusStr = String(obj.status ?? "—");
                    const nomeArq = String(
                      obj.nome_arquivo ?? obj.arquivo ?? `Log #${obj.id ?? inicioVisivel + i}`,
                    );
                    const podeRev =
                      typeof obj.pode_reverter === "boolean" ? obj.pode_reverter : undefined;
                    return (
                      <LinhaTabela key={String(obj.id ?? inicioVisivel + i)}>
                        <Td className="truncate font-medium" title={nomeArq}>
                          {nomeArq}
                        </Td>
                        <Td>
                          <BadgeStatus tom={tomStatusLog(statusStr)}>{statusStr}</BadgeStatus>
                        </Td>
                        <Td className="truncate text-xs text-muted-foreground tabular-nums">
                          {formatarDataLog(obj.iniciado_em ?? obj.criado_em)}
                        </Td>
                        {tipo === "osab" ? (
                          <Td className="text-right">
                            {obj.id != null ? (
                              <AcoesLogOsab
                                slug={slug}
                                id={String(obj.id)}
                                status={statusStr}
                                podeReverter={podeRev}
                              />
                            ) : (
                              "—"
                            )}
                          </Td>
                        ) : null}
                      </LinhaTabela>
                    );
                  })}
                </tbody>
              </TabelaOperacional>
            </AreaTabela>

            {/* Mobile (< md): Cards compactos sem sobreposição nem overflow */}
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
              {logs.map((obj, i) => {
                const statusStr = String(obj.status ?? "—");
                const nomeArq = String(
                  obj.nome_arquivo ?? obj.arquivo ?? `Log #${obj.id ?? inicioVisivel + i}`,
                );
                const podeRev =
                  typeof obj.pode_reverter === "boolean" ? obj.pode_reverter : undefined;
                return (
                  <article
                    key={String(obj.id ?? inicioVisivel + i)}
                    className="flex flex-col gap-1.5 rounded-xl border border-border bg-card p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="min-w-0 flex-1 truncate text-sm font-medium text-foreground" title={nomeArq}>
                        {nomeArq}
                      </p>
                      <BadgeStatus tom={tomStatusLog(statusStr)}>{statusStr}</BadgeStatus>
                    </div>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      Início: {formatarDataLog(obj.iniciado_em ?? obj.criado_em)}
                    </p>
                    {tipo === "osab" && obj.id != null ? (
                      <div className="flex justify-end pt-1">
                        <AcoesLogOsab
                          slug={slug}
                          id={String(obj.id)}
                          status={statusStr}
                          podeReverter={podeRev}
                        />
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>

            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span className="tabular-nums">
                Mostrando {inicioVisivel}–{fimVisivel} de {total.toLocaleString("pt-BR")} registro(s) · pág.{" "}
                {paginaAtual}/{totalPaginas}
              </span>
              <div className="flex items-center gap-1.5">
                {paginaAtual > 1 ? (
                  <Link
                    href={hrefPagina(paginaAtual - 1)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-foreground hover:bg-muted"
                  >
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                    Anterior
                  </Link>
                ) : (
                  <span className="inline-flex h-7 items-center gap-1 rounded-md border border-border/60 px-2.5 opacity-50">
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                    Anterior
                  </span>
                )}
                {paginaAtual < totalPaginas ? (
                  <Link
                    href={hrefPagina(paginaAtual + 1)}
                    className="inline-flex h-7 items-center gap-1 rounded-md border border-border bg-card px-2.5 text-foreground hover:bg-muted"
                  >
                    Próxima
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <span className="inline-flex h-7 items-center gap-1 rounded-md border border-border/60 px-2.5 opacity-50">
                    Próxima
                    <ChevronRight className="size-3.5" aria-hidden="true" />
                  </span>
                )}
              </div>
            </footer>
          </>
        )}
      </div>
    </Shell>
  );
}

function Shell({
  slug,
  aba,
  tipo,
  children,
}: {
  slug: string;
  aba: Aba;
  tipo: Tipo;
  children: ReactNode;
}) {
  return (
    <div className={CASCA_OPERACAO}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-base font-semibold tracking-tight sm:text-lg">Importações</h1>
          <nav aria-label="Seções de importações" className="flex shrink-0 gap-1 overflow-x-auto">
            {(
              [
                { valor: "processos" as const, rotulo: "Processos" },
                { valor: "validacoes" as const, rotulo: "Validações" },
              ] as const
            ).map(({ valor, rotulo }) => {
              const href =
                valor === "processos"
                  ? `/t/${slug}/importacoes?tipo=${tipo}`
                  : `/t/${slug}/importacoes?aba=validacoes&tipo=${tipo}`;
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

        <BotaoNovaImportacao slug={slug} tipoAtual={tipo} tipos={TIPOS} />
      </header>
      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">{children}</div>
    </div>
  );
}

export default function PaginaImportacoes({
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
