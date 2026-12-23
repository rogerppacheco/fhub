import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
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
import {
  AcoesDoc,
  AcoesUrl,
  BotaoNovoConhecimento,
} from "@/components/conhecimento-ia/formularios";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chamarApi } from "@/lib/api";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { formatarDataHoraBr } from "@/lib/datas";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Conhecimento IA" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "docs" | "urls";

const PAGE_SIZE = 25;

type RespostaIa = {
  resultados?: Array<Record<string, unknown>>;
  results?: Array<Record<string, unknown>>;
  total?: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
};

function primeiro(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

function situacaoItem(obj: Record<string, unknown>): {
  texto: string;
  tom: "positivo" | "alerta" | "neutro";
} {
  if (obj.ativo === false) return { texto: "Inativo", tom: "neutro" };
  if (obj.tem_conteudo === true) return { texto: "Indexado", tom: "positivo" };
  if (obj.tem_conteudo === false) return { texto: "Sem texto", tom: "alerta" };
  if (typeof obj.status === "string" && obj.status.trim()) {
    return { texto: obj.status.trim(), tom: "neutro" };
  }
  return { texto: "Ativo", tom: "positivo" };
}

function hrefPagina(slug: string, aba: Aba, q: string, page: number) {
  const sp = new URLSearchParams();
  if (aba === "urls") sp.set("aba", "urls");
  if (q) sp.set("q", q);
  if (page > 1) sp.set("page", String(page));
  const qs = sp.toString();
  return qs ? `/t/${slug}/conhecimento-ia?${qs}` : `/t/${slug}/conhecimento-ia`;
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba: Aba = primeiro(busca.aba) === "urls" ? "urls" : "docs";
  const q = primeiro(busca.q).trim();
  const pageReq = Math.max(1, Number.parseInt(primeiro(busca.page) || "1", 10) || 1);

  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const apiQs = new URLSearchParams({
    page: String(pageReq),
    page_size: String(PAGE_SIZE),
  });
  if (q) apiQs.set("q", q);

  const basePath =
    aba === "urls" ? "/api/crm/conhecimento-ia/urls/" : "/api/crm/conhecimento-ia/list/";
  const resposta = await chamarApi<RespostaIa | Array<Record<string, unknown>>>(
    `${basePath}?${apiQs.toString()}`,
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
    : ((dados.resultados ?? dados.results ?? []) as Array<Record<string, unknown>>);
  const total = !Array.isArray(dados) && typeof dados.total === "number" ? dados.total : itens.length;
  const pagina = !Array.isArray(dados) && typeof dados.page === "number" ? dados.page : pageReq;
  const totalPaginas =
    !Array.isArray(dados) && typeof dados.total_pages === "number"
      ? dados.total_pages
      : Math.max(1, Math.ceil(total / PAGE_SIZE));
  const inicioFaixa = total > 0 ? (pagina - 1) * PAGE_SIZE + 1 : 0;
  const fimFaixa = Math.min(total, pagina * PAGE_SIZE);

  return (
    <div className={CASCA_OPERACAO}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-lg font-semibold tracking-tight">Conhecimento IA</h1>
          <nav aria-label="Tipo de conteúdo" className="flex shrink-0 gap-1">
            {(
              [
                { valor: "docs", rotulo: "Documentos" },
                { valor: "urls", rotulo: "URLs" },
              ] as const
            ).map(({ valor, rotulo }) => (
              <Link
                key={valor}
                href={hrefPagina(slug, valor, "", 1)}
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
          <form
            action={`/t/${slug}/conhecimento-ia`}
            method="get"
            className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial"
          >
            {aba === "urls" ? <input type="hidden" name="aba" value="urls" /> : null}
            <div className="relative min-w-0 flex-1 sm:w-56 sm:flex-initial">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                name="q"
                defaultValue={q}
                placeholder={aba === "urls" ? "Buscar URL…" : "Buscar…"}
                aria-label={aba === "urls" ? "Buscar URL" : "Buscar documento"}
                className="h-control-compact pl-8"
              />
            </div>
            <Button type="submit" tamanho="pequeno" variante="contorno">
              Filtrar
            </Button>
          </form>
          <BotaoNovoConhecimento slug={slug} aba={aba} />
        </div>
      </header>

      {itens.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-4 py-10 text-center">
          <p className="text-sm text-muted-foreground">
            {q
              ? `Nenhum resultado para “${q}”.`
              : aba === "urls"
                ? "Nenhuma URL cadastrada na base da IA."
                : "Nenhum documento enviado para a base da IA."}
          </p>
        </div>
      ) : (
        <>
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
            {itens.map((obj, i) => {
              const titulo = String(
                obj.titulo ?? obj.url ?? obj.nome_original ?? `Item #${obj.id ?? i + 1}`,
              );
              const subtitulo =
                aba === "urls"
                  ? String(obj.url ?? "")
                  : obj.nome_original && String(obj.nome_original) !== titulo
                    ? String(obj.nome_original)
                    : "";
              const sit = situacaoItem(obj);
              const ativo = obj.ativo !== false;

              return (
                <li
                  key={String(obj.id ?? i)}
                  className="rounded-lg border border-border bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{titulo}</p>
                      {subtitulo ? (
                        <p className="truncate text-xs text-muted-foreground">{subtitulo}</p>
                      ) : null}
                    </div>
                    {obj.id != null ? (
                      aba === "urls" ? (
                        <AcoesUrl slug={slug} id={String(obj.id)} ativo={ativo} titulo={titulo} />
                      ) : (
                        <AcoesDoc slug={slug} id={String(obj.id)} ativo={ativo} titulo={titulo} />
                      )
                    ) : null}
                  </div>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2 text-xs text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <BadgeStatus tom={sit.tom}>{sit.texto}</BadgeStatus>
                      {aba === "docs" && obj.tipo ? (
                        <span className="font-mono">{String(obj.tipo)}</span>
                      ) : null}
                    </div>
                    <span className="tabular-nums">
                      {formatarDataHoraBr(obj.data_upload as string | null | undefined)}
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
                  <Th>{aba === "urls" ? "URL / Título" : "Documento"}</Th>
                  {aba === "docs" ? <Th className="w-24">Tipo</Th> : null}
                  <Th className="w-36">Enviado em</Th>
                  <Th className="w-28">Situação</Th>
                  <Th className="w-16 text-right">
                    <span className="sr-only">Ações</span>
                  </Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {itens.map((obj, i) => {
                  const titulo = String(
                    obj.titulo ?? obj.url ?? obj.nome_original ?? `Item #${obj.id ?? i + 1}`,
                  );
                  const subtitulo =
                    aba === "urls"
                      ? String(obj.url ?? "")
                      : obj.nome_original && String(obj.nome_original) !== titulo
                        ? String(obj.nome_original)
                        : "";
                  const sit = situacaoItem(obj);
                  const ativo = obj.ativo !== false;

                  return (
                    <LinhaTabela key={String(obj.id ?? i)}>
                      <Td>
                        <span className="block max-w-md truncate font-medium" title={titulo}>
                          {titulo}
                        </span>
                        {subtitulo ? (
                          <span
                            className="block max-w-md truncate text-xs text-muted-foreground"
                            title={subtitulo}
                          >
                            {subtitulo}
                          </span>
                        ) : null}
                      </Td>
                      {aba === "docs" ? (
                        <Td className="font-mono text-xs text-muted-foreground">
                          {String(obj.tipo ?? "—")}
                        </Td>
                      ) : null}
                      <Td className="text-xs text-muted-foreground tabular-nums">
                        {formatarDataHoraBr(obj.data_upload as string | null | undefined)}
                      </Td>
                      <Td>
                        <BadgeStatus tom={sit.tom}>{sit.texto}</BadgeStatus>
                      </Td>
                      <Td>
                        {obj.id != null ? (
                          aba === "urls" ? (
                            <AcoesUrl slug={slug} id={String(obj.id)} ativo={ativo} titulo={titulo} />
                          ) : (
                            <AcoesDoc slug={slug} id={String(obj.id)} ativo={ativo} titulo={titulo} />
                          )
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

      {total > 0 ? (
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Mostrando {inicioFaixa}–{fimFaixa} de {total} · pág. {pagina}/{totalPaginas}
          </span>
          <div className="flex items-center gap-1.5">
            <Button asChild tamanho="pequeno" variante="contorno" disabled={pagina <= 1}>
              <Link
                href={hrefPagina(slug, aba, q, Math.max(1, pagina - 1))}
                aria-disabled={pagina <= 1}
                className={pagina <= 1 ? "pointer-events-none opacity-50" : undefined}
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Anterior
              </Link>
            </Button>
            <Button asChild tamanho="pequeno" variante="contorno" disabled={pagina >= totalPaginas}>
              <Link
                href={hrefPagina(slug, aba, q, Math.min(totalPaginas, pagina + 1))}
                aria-disabled={pagina >= totalPaginas}
                className={pagina >= totalPaginas ? "pointer-events-none opacity-50" : undefined}
              >
                Próxima
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </footer>
      ) : null}
    </div>
  );
}

export default function PaginaConhecimentoIa({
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
