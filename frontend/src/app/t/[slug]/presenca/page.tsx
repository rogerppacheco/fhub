import { ChevronLeft, ChevronRight } from "lucide-react";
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
import {
  BotaoConfirmacaoDiaDrawer,
  BotaoMarcarPresencaDrawer,
} from "@/components/presenca/formularios";
import { Button } from "@/components/ui/button";
import { chamarApi } from "@/lib/api";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { adicionarDiasIso, formatarDataBr, inicioSemanaIsoSP } from "@/lib/datas";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Presença" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "equipe" | "todos" | "segunda";

const PAGE_SIZE = 25;

type RespostaDrfPaginada = {
  count?: number;
  next?: string | null;
  previous?: string | null;
  results?: Array<Record<string, unknown>>;
};

function primeiro(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

function nomeUsuario(u: Record<string, unknown>, idFallback: string): string {
  const nomeCompleto = `${String(u.first_name ?? "")} ${String(u.last_name ?? "")}`.trim();
  return String(
    u.nome ?? u.colaborador_nome ?? (nomeCompleto || u.username || `Usuário #${idFallback}`),
  );
}

function hrefPresenca(
  slug: string,
  params: { aba: Aba; colaborador?: string; data?: string; semana?: string; page?: number },
) {
  const sp = new URLSearchParams();
  if (params.aba !== "equipe") sp.set("aba", params.aba);
  if (params.colaborador) sp.set("colaborador", params.colaborador);
  if (params.data) sp.set("data", params.data);
  if (params.semana) sp.set("semana", params.semana);
  if (params.page && params.page > 1) sp.set("page", String(params.page));
  const qs = sp.toString();
  return qs ? `/t/${slug}/presenca?${qs}` : `/t/${slug}/presenca`;
}

function Shell({
  slug,
  aba,
  semana,
  acaoHeader,
  children,
}: {
  slug: string;
  aba: Aba;
  semana?: string;
  acaoHeader?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={CASCA_OPERACAO}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-lg font-semibold tracking-tight">Presença</h1>
          <nav aria-label="Seções de Presença" className="flex shrink-0 gap-1 overflow-x-auto">
            {(
              [
                { valor: "equipe", rotulo: "Minha Equipe" },
                { valor: "todos", rotulo: "Todos os Usuários" },
                { valor: "segunda", rotulo: "Painel Segunda" },
              ] as const
            ).map(({ valor, rotulo }) => (
              <Link
                key={valor}
                href={hrefPresenca(slug, { aba: valor })}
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
          {semana ? (
            <span className="text-xs text-muted-foreground">
              Semana de {formatarDataBr(semana)}
            </span>
          ) : null}
        </div>
        {acaoHeader ? <div className="flex shrink-0 items-center gap-1.5">{acaoHeader}</div> : null}
      </header>
      {children}
    </div>
  );
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  await exigirEmpresa(slug);

  const abaRaw = primeiro(busca.aba);
  const aba: Aba =
    abaRaw === "todos" ? "todos" : abaRaw === "segunda" ? "segunda" : "equipe";
  const colaboradorRaw = primeiro(busca.colaborador).trim();
  const dataFiltro = primeiro(busca.data).trim();
  const semanaRaw = primeiro(busca.semana).trim();
  const semana = inicioSemanaIsoSP(semanaRaw || undefined);
  const pageReq = Math.max(1, Number.parseInt(primeiro(busca.page) || "1", 10) || 1);

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  if (aba === "segunda") {
    const resposta = await chamarApi<Record<string, unknown>>(
      `/api/crm/painel-segunda/?semana=${semana}`,
      { token, empresa: slug, tempoLimiteMs: 60_000 },
    );
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const dados = resposta.dados;
    const lista = Array.isArray(dados)
      ? (dados as Array<Record<string, unknown>>)
      : Array.isArray((dados as { resultados?: unknown[] }).resultados)
        ? ((dados as { resultados: Array<Record<string, unknown>> }).resultados)
        : Array.isArray((dados as { items?: unknown[] }).items)
          ? ((dados as { items: Array<Record<string, unknown>> }).items)
          : Array.isArray((dados as { colaboradores?: unknown[] }).colaboradores)
            ? ((dados as { colaboradores: Array<Record<string, unknown>> }).colaboradores)
            : null;

    return (
      <Shell
        slug={slug}
        aba={aba}
        semana={semana}
        acaoHeader={<BotaoConfirmacaoDiaDrawer slug={slug} />}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
          <form
            action={`/t/${slug}/presenca`}
            method="get"
            className="flex flex-wrap items-center gap-1.5"
          >
            <input type="hidden" name="aba" value="segunda" />
            <input
              type="date"
              name="semana"
              defaultValue={semana}
              aria-label="Semana (segunda-feira)"
              className="h-control-compact w-40 rounded-md border border-input bg-card px-2 text-sm"
            />
            <Button type="submit" tamanho="pequeno" variante="contorno">
              Filtrar
            </Button>
          </form>

          <div className="flex items-center gap-1.5">
            <Button asChild tamanho="pequeno" variante="contorno">
              <Link href={hrefPresenca(slug, { aba: "segunda", semana: adicionarDiasIso(semana, -7) })}>
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Anterior
              </Link>
            </Button>
            <Button asChild tamanho="pequeno" variante="contorno">
              <Link href={hrefPresenca(slug, { aba: "segunda", semana: adicionarDiasIso(semana, 7) })}>
                Próxima
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>

        {lista && lista.length > 0 ? (
          <AreaTabela>
            <TabelaOperacional>
              <CabecalhoTabela>
                <tr>
                  <Th>Colaborador</Th>
                  <Th className="w-36">Situação</Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {lista.map((obj, i) => (
                  <LinhaTabela key={String(obj.id ?? i)}>
                    <Td className="font-medium">
                      {nomeUsuario(obj, String(obj.id ?? i + 1))}
                    </Td>
                    <Td>
                      <BadgeStatus>
                        {String(obj.status_label ?? obj.status ?? obj.presente ?? "—")}
                      </BadgeStatus>
                    </Td>
                  </LinhaTabela>
                ))}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        ) : (
          <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Nenhum registro para a semana de {formatarDataBr(semana)}.
          </p>
        )}
      </Shell>
    );
  }

  const caminho =
    aba === "todos"
      ? "/api/presenca/todos-usuarios/?participa_controle_presenca=true"
      : "/api/presenca/minha-equipe/?participa_controle_presenca=true";

  const [usuariosResp, motivosResp] = await Promise.all([
    chamarApi<RespostaDrfPaginada | Array<Record<string, unknown>>>(caminho, {
      token,
      empresa: slug,
      tempoLimiteMs: 60_000,
    }),
    chamarApi<RespostaDrfPaginada | Array<Record<string, unknown>>>("/api/presenca/motivos/", {
      token,
      empresa: slug,
    }),
  ]);

  if (!usuariosResp.ok) {
    if (usuariosResp.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (usuariosResp.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const usuarios = Array.isArray(usuariosResp.dados)
    ? usuariosResp.dados
    : (usuariosResp.dados.results ?? []);
  const motivos = motivosResp.ok
    ? Array.isArray(motivosResp.dados)
      ? motivosResp.dados
      : (motivosResp.dados.results ?? [])
    : [];

  const colaboradorId =
    colaboradorRaw || String(usuarios[0]?.id ?? usuarios[0]?.user_id ?? "");
  const colaboradorObj = usuarios.find(
    (u) => String(u.id ?? u.user_id ?? "") === colaboradorId,
  );
  const colaboradorNome = colaboradorObj ? nomeUsuario(colaboradorObj, colaboradorId) : undefined;

  let registros: Array<Record<string, unknown>> = [];
  let totalRegistros = 0;
  let temAnterior = false;
  let temProxima = false;

  if (colaboradorId) {
    const regQs = new URLSearchParams({
      colaborador: colaboradorId,
      page: String(pageReq),
      page_size: String(PAGE_SIZE),
    });
    if (dataFiltro) regQs.set("data", dataFiltro);
    const reg = await chamarApi<RespostaDrfPaginada | Array<Record<string, unknown>>>(
      `/api/presenca/registros/?${regQs.toString()}`,
      { token, empresa: slug },
    );
    if (reg.ok) {
      if (Array.isArray(reg.dados)) {
        registros = reg.dados;
        totalRegistros = reg.dados.length;
      } else {
        registros = reg.dados.results ?? [];
        totalRegistros = typeof reg.dados.count === "number" ? reg.dados.count : registros.length;
        temAnterior = Boolean(reg.dados.previous);
        temProxima = Boolean(reg.dados.next);
      }
    }
  }

  const totalPaginas = Math.max(1, Math.ceil(totalRegistros / PAGE_SIZE));
  const inicioFaixa = totalRegistros > 0 ? (pageReq - 1) * PAGE_SIZE + 1 : 0;
  const fimFaixa = Math.min(totalRegistros, pageReq * PAGE_SIZE);

  return (
    <Shell
      slug={slug}
      aba={aba}
      acaoHeader={
        <BotaoMarcarPresencaDrawer
          slug={slug}
          colaboradorId={colaboradorId}
          colaboradorNome={colaboradorNome}
          motivos={motivos}
        />
      }
    >
      <form
        action={`/t/${slug}/presenca`}
        method="get"
        className="flex shrink-0 flex-wrap items-center gap-1.5"
      >
        {aba !== "equipe" ? <input type="hidden" name="aba" value={aba} /> : null}
        <select
          name="colaborador"
          defaultValue={colaboradorId}
          aria-label="Selecionar colaborador"
          className="h-control-compact w-full rounded-md border border-input bg-card px-2.5 text-sm sm:w-64"
        >
          {usuarios.length === 0 ? (
            <option value="">Nenhum colaborador disponível</option>
          ) : (
            usuarios.map((u, i) => {
              const id = String(u.id ?? u.user_id ?? i);
              return (
                <option key={id} value={id}>
                  {nomeUsuario(u, id)}
                </option>
              );
            })
          )}
        </select>
        <input
          type="date"
          name="data"
          defaultValue={dataFiltro}
          aria-label="Filtrar por data"
          className="h-control-compact w-40 rounded-md border border-input bg-card px-2 text-sm"
        />
        <Button type="submit" tamanho="pequeno" variante="contorno">
          Filtrar
        </Button>
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
          {usuarios.length} colaborador(es)
        </span>
      </form>

      <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[240px_1fr]">
        <ul className="hidden min-h-0 divide-y divide-border overflow-auto rounded-lg border border-border bg-card lg:block">
          {usuarios.length === 0 ? (
            <li className="px-3 py-4 text-sm text-muted-foreground">Nenhum colaborador.</li>
          ) : (
            usuarios.map((u, i) => {
              const id = String(u.id ?? u.user_id ?? i);
              return (
                <li key={id}>
                  <Link
                    href={hrefPresenca(slug, { aba, colaborador: id, data: dataFiltro })}
                    className={cn(
                      "block truncate px-3 py-2 text-sm",
                      colaboradorId === id
                        ? "bg-muted font-medium text-foreground"
                        : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                    )}
                  >
                    {nomeUsuario(u, id)}
                  </Link>
                </li>
              );
            })
          )}
        </ul>

        <div className="flex min-h-0 flex-col gap-2 overflow-hidden">
          {registros.length === 0 ? (
            <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              {usuarios.length === 0
                ? "Nenhum colaborador encontrado nesta visão."
                : "Nenhum registro de presença para o colaborador selecionado."}
            </div>
          ) : (
            <AreaTabela>
              <TabelaOperacional>
                <CabecalhoTabela>
                  <tr>
                    <Th className="w-28">Data</Th>
                    <Th>Colaborador</Th>
                    <Th className="w-28">Situação</Th>
                    <Th>Motivo / Observação</Th>
                  </tr>
                </CabecalhoTabela>
                <tbody>
                  {registros.map((obj, i) => {
                    const presente = obj.status === true || obj.status === 1 || obj.status === "1";
                    const ausente = obj.status === false || obj.status === 0 || obj.status === "0";
                    const situacaoTexto = presente
                      ? "Presente"
                      : ausente
                        ? "Ausente"
                        : String(obj.status_label ?? obj.status ?? "—");
                    const detalhe = [obj.motivo_nome, obj.observacao]
                      .filter(Boolean)
                      .map(String)
                      .join(" · ");

                    return (
                      <LinhaTabela key={String(obj.id ?? i)}>
                        <Td className="font-mono text-xs tabular-nums">
                          {formatarDataBr(obj.data as string | null | undefined)}
                        </Td>
                        <Td className="font-medium">
                          {String(obj.colaborador_nome ?? colaboradorNome ?? "—")}
                        </Td>
                        <Td>
                          <BadgeStatus
                            tom={presente ? "positivo" : ausente ? "negativo" : "neutro"}
                          >
                            {situacaoTexto}
                          </BadgeStatus>
                        </Td>
                        <Td className="text-xs text-muted-foreground">{detalhe || "—"}</Td>
                      </LinhaTabela>
                    );
                  })}
                </tbody>
              </TabelaOperacional>
            </AreaTabela>
          )}

          {totalRegistros > 0 ? (
            <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
              <span className="tabular-nums">
                Mostrando {inicioFaixa}–{fimFaixa} de {totalRegistros} · pág. {pageReq}/{totalPaginas}
              </span>
              <div className="flex items-center gap-1.5">
                <Button asChild tamanho="pequeno" variante="contorno" disabled={!temAnterior}>
                  <Link
                    href={hrefPresenca(slug, {
                      aba,
                      colaborador: colaboradorId,
                      data: dataFiltro,
                      page: Math.max(1, pageReq - 1),
                    })}
                    aria-disabled={!temAnterior}
                    className={!temAnterior ? "pointer-events-none opacity-50" : undefined}
                  >
                    <ChevronLeft className="size-3.5" aria-hidden="true" />
                    Anterior
                  </Link>
                </Button>
                <Button asChild tamanho="pequeno" variante="contorno" disabled={!temProxima}>
                  <Link
                    href={hrefPresenca(slug, {
                      aba,
                      colaborador: colaboradorId,
                      data: dataFiltro,
                      page: pageReq + 1,
                    })}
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
        </div>
      </div>
    </Shell>
  );
}

export default function PaginaPresenca({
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
