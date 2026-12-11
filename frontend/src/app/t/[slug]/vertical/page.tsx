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
import { AcoesCdoi, FormNovaCdoi } from "@/components/vertical/formularios";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { chamarApi } from "@/lib/api";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Vertical" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "dashboard" | "nova" | "lista" | "cnpj" | "config";

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba =
    abaRaw === "nova"
      ? "nova"
      : abaRaw === "lista"
        ? "lista"
        : abaRaw === "cnpj"
          ? "cnpj"
          : abaRaw === "config"
            ? "config"
            : "dashboard";
  const uf = typeof busca.uf === "string" ? busca.uf : "";
  const municipio = typeof busca.municipio === "string" ? busca.municipio : "";

  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  if (aba === "nova") {
    return (
      <Shell slug={slug} aba={aba}>
        <div className="min-h-0 flex-1 overflow-auto">
          <FormNovaCdoi slug={slug} />
        </div>
      </Shell>
    );
  }

  if (aba === "dashboard") {
    const resposta = await chamarApi<Record<string, unknown>>("/api/crm/cdoi/dashboard/", {
      token,
      empresa: slug,
    });
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const entradas = Object.entries(resposta.dados).filter(
      ([, v]) => typeof v === "number" || typeof v === "string",
    );
    return (
      <Shell slug={slug} aba={aba}>
        <div className="min-h-0 flex-1 overflow-auto">
          {entradas.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
              Dashboard CDOI sem métricas.
            </p>
          ) : (
            <dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {entradas.slice(0, 12).map(([k, v]) => (
                <div key={k} className="rounded-lg border border-border bg-card px-3 py-2.5">
                  <dt className="text-sm text-muted-foreground">{k.replaceAll("_", " ")}</dt>
                  <dd className="mt-0.5 text-lg font-semibold">{String(v)}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      </Shell>
    );
  }

  if (aba === "config") {
    const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>("/api/regras-automacao/", {
      token,
      empresa: slug,
    });
    if (!resposta.ok) return <AvisoDeListagem motivo="indisponivel" />;
    const itens = Array.isArray(resposta.dados)
      ? (resposta.dados as Array<Record<string, unknown>>)
      : (((resposta.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);
    return (
      <Shell slug={slug} aba={aba}>
        <Lista
          vazia="Nenhuma regra de automação."
          itens={itens}
          titulo={(o) => String(o.nome ?? o.titulo ?? `Regra #${o.id}`)}
          extra={(o) => String(o.ativo === false ? "Inativa" : o.tipo ?? "—")}
        />
      </Shell>
    );
  }

  if (aba === "cnpj") {
    const qs = new URLSearchParams();
    if (uf) qs.set("uf", uf);
    if (municipio) qs.set("municipio", municipio);
    const caminho = `/api/crm/cdoi/cnpj-estabelecimentos/${qs.toString() ? `?${qs}` : ""}`;
    const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>(caminho, {
      token,
      empresa: slug,
      tempoLimiteMs: 60_000,
    });
    const itens = resposta.ok
      ? Array.isArray(resposta.dados)
        ? (resposta.dados as Array<Record<string, unknown>>)
        : (((resposta.dados as { results?: unknown[] }).results || []) as Array<
            Record<string, unknown>
          >)
      : [];
    return (
      <Shell slug={slug} aba={aba}>
        <BarraFiltros ativos={(uf ? 1 : 0) + (municipio ? 1 : 0)}>
          <form className="flex flex-wrap items-center gap-2" action={`/t/${slug}/vertical`} method="get">
            <input type="hidden" name="aba" value="cnpj" />
            <input
              name="uf"
              defaultValue={uf}
              placeholder="UF"
              className="h-control-compact w-20 rounded-md border border-input bg-card px-2 text-sm"
            />
            <input
              name="municipio"
              defaultValue={municipio}
              placeholder="Município"
              className="h-control-compact rounded-md border border-input bg-card px-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex h-control-compact items-center rounded-md border border-border bg-card px-2.5 text-[13px] font-medium"
            >
              Filtrar
            </button>
          </form>
        </BarraFiltros>
        {!resposta.ok ? (
          <p className="text-sm text-muted-foreground">
            API CNPJ indisponível ({resposta.status}). Importe a base em Importações → CNPJ.
          </p>
        ) : (
          <Lista
            vazia="Nenhum estabelecimento."
            itens={itens}
            titulo={(o) => String(o.razao_social ?? o.nome_fantasia ?? o.cnpj ?? `CNPJ #${o.id}`)}
            extra={(o) => String(o.municipio ?? o.bairro ?? "—")}
          />
        )}
      </Shell>
    );
  }

  const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>("/api/crm/cdoi/listar/", {
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }
  const itens = Array.isArray(resposta.dados)
    ? (resposta.dados as Array<Record<string, unknown>>)
    : (((resposta.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);

  return (
    <Shell slug={slug} aba={aba}>
      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhuma solicitação CDOI.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Solicitação</Th>
                <Th>Status</Th>
                <Th>
                  <span className="sr-only">Ações</span>
                </Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {itens.slice(0, 100).map((obj, i) => (
                <LinhaTabela key={String(obj.id ?? i)}>
                  <Td className="font-medium">
                    {String(obj.nome_condominio ?? obj.titulo ?? `CDOI #${obj.id ?? i + 1}`)}
                  </Td>
                  <Td>
                    <BadgeStatus>{String(obj.status ?? "—")}</BadgeStatus>
                  </Td>
                  <Td>{obj.id != null ? <AcoesCdoi slug={slug} id={String(obj.id)} /> : null}</Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}
    </Shell>
  );
}

function Lista({
  itens,
  vazia,
  titulo,
  extra,
}: {
  itens: Array<Record<string, unknown>>;
  vazia: string;
  titulo: (o: Record<string, unknown>) => string;
  extra: (o: Record<string, unknown>) => string;
}) {
  if (!itens.length) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        {vazia}
      </p>
    );
  }
  return (
    <AreaTabela>
      <TabelaOperacional>
        <CabecalhoTabela>
          <tr>
            <Th>Registro</Th>
            <Th>Detalhe</Th>
          </tr>
        </CabecalhoTabela>
        <tbody>
          {itens.slice(0, 100).map((obj, i) => (
            <LinhaTabela key={String(obj.id ?? i)}>
              <Td className="font-medium">{titulo(obj)}</Td>
              <Td className="text-muted-foreground">{extra(obj)}</Td>
            </LinhaTabela>
          ))}
        </tbody>
      </TabelaOperacional>
    </AreaTabela>
  );
}

function Shell({ slug, aba, children }: { slug: string; aba: Aba; children: ReactNode }) {
  return (
    <div className={CASCA_OPERACAO}>
      <div className="flex h-control-compact shrink-0 items-center gap-2">
        <h1 className="text-lg font-semibold tracking-tight">Vertical</h1>
        {aba !== "nova" ? (
          <Link
            href={`/t/${slug}/vertical?aba=nova`}
            className="ml-auto inline-flex h-control-compact items-center rounded-lg bg-primary px-2.5 text-[13px] font-medium text-primary-foreground"
          >
            Nova solicitação
          </Link>
        ) : null}
      </div>
      <nav className="shrink-0 overflow-x-auto">
        <div className="flex min-w-max gap-1 border-b border-border">
          {(
            [
              { valor: "dashboard", rotulo: "Dashboard" },
              { valor: "nova", rotulo: "Nova Solicitação" },
              { valor: "lista", rotulo: "Meus Acionamentos" },
              { valor: "cnpj", rotulo: "CNPJ" },
              { valor: "config", rotulo: "Configuração" },
            ] as const
          ).map(({ valor, rotulo }) => {
            const href =
              valor === "dashboard" ? `/t/${slug}/vertical` : `/t/${slug}/vertical?aba=${valor}`;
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
        </div>
      </nav>
      {children}
    </div>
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
