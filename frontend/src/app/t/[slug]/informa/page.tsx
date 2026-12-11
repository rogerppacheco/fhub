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
import { FormComunicado } from "@/components/informa/formularios";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { chamarApi } from "@/lib/api";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Informa" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "comunicados" | "bot";

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba = abaRaw === "bot" ? "bot" : "comunicados";
  const diasRaw = Array.isArray(busca.dias) ? busca.dias[0] : busca.dias;
  const dias = diasRaw === "30" || diasRaw === "14" ? diasRaw : "7";

  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  if (aba === "bot") {
    const resposta = await chamarApi<Record<string, unknown>>(
      `/api/crm/estatisticas-bot/?dias=${dias}`,
      { token, empresa: slug },
    );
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
        <BarraFiltros ativos={dias !== "7" ? 1 : 0}>
          <div className="flex flex-wrap gap-1.5">
            {(["7", "14", "30"] as const).map((d) => (
              <Link
                key={d}
                href={`/t/${slug}/informa?aba=bot&dias=${d}`}
                className={cn(
                  "inline-flex h-control-compact items-center rounded-md border px-2.5 text-xs font-medium",
                  dias === d ? "border-foreground" : "border-border text-muted-foreground",
                )}
              >
                {d} dias
              </Link>
            ))}
          </div>
        </BarraFiltros>
        <div className="min-h-0 flex-1 overflow-auto">
          {entradas.length === 0 ? (
            <pre className="overflow-auto rounded-lg border border-border bg-card p-3 text-xs">
              {JSON.stringify(resposta.dados, null, 2)}
            </pre>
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

  const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>(
    "/api/crm/comunicados/",
    { token, empresa: slug },
  );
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
      <FormComunicado slug={slug} />
      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum comunicado programado.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Comunicado</Th>
                <Th>Situação</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {itens.slice(0, 100).map((obj, i) => (
                <LinhaTabela key={String(obj.id ?? i)}>
                  <Td className="font-medium">
                    {String(obj.titulo ?? `Comunicado #${obj.id ?? i + 1}`)}
                  </Td>
                  <Td>
                    <BadgeStatus>
                      {String(obj.status ?? obj.agendado_para ?? obj.criado_em ?? "—")}
                    </BadgeStatus>
                  </Td>
                </LinhaTabela>
              ))}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}
    </Shell>
  );
}

function Shell({
  slug,
  aba,
  children,
}: {
  slug: string;
  aba: Aba;
  children: React.ReactNode;
}) {
  return (
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        Informa
      </h1>
      <nav className="shrink-0">
        <div className="flex gap-1 border-b border-border">
          {(
            [
              { valor: "comunicados", rotulo: "Comunicados" },
              { valor: "bot", rotulo: "Dashboard Bot" },
            ] as const
          ).map(({ valor, rotulo }) => {
            const href =
              valor === "comunicados" ? `/t/${slug}/informa` : `/t/${slug}/informa?aba=${valor}`;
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
