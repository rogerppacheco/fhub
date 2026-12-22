import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Bônus M10" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "m10" | "fpd" | "analise";

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: "m10", rotulo: "Bônus M-10" },
  { valor: "fpd", rotulo: "FPD (Primeira Fatura)" },
  { valor: "analise", rotulo: "Análise de Buscas" },
];

function abaValida(v: unknown): Aba {
  const s = Array.isArray(v) ? v[0] : v;
  if (s === "fpd" || s === "analise" || s === "m10") return s;
  return "m10";
}

async function api<T>(slug: string, caminho: string) {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return chamarApi<T>(caminho, { token, empresa: slug, tempoLimiteMs: 60_000 });
}

function Lista({ itens }: { itens: Array<Record<string, unknown>> }) {
  if (!itens.length) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Nenhum registro.
      </p>
    );
  }
  return (
    <AreaTabela>
      <TabelaOperacional>
        <CabecalhoTabela>
          <tr>
            <Th>Registro</Th>
            <Th>Indicador</Th>
          </tr>
        </CabecalhoTabela>
        <tbody>
          {itens.slice(0, 100).map((obj, i) => {
            const indicador = String(
              obj.total_instalados ?? obj.total_elegivel_bonus ?? obj.status ?? "—",
            );
            return (
              <LinhaTabela key={String(obj.id ?? i)}>
                <Td className="font-medium">
                  {String(
                    obj.mes_referencia ??
                      obj.nome ??
                      obj.os ??
                      obj.contrato ??
                      `Item #${obj.id ?? i + 1}`,
                  )}
                </Td>
                <Td>
                  {obj.status != null && obj.total_instalados == null && obj.total_elegivel_bonus == null ? (
                    <BadgeStatus>{indicador}</BadgeStatus>
                  ) : (
                    <span className="tabular-nums">{indicador}</span>
                  )}
                </Td>
              </LinhaTabela>
            );
          })}
        </tbody>
      </TabelaOperacional>
    </AreaTabela>
  );
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaValida(busca.aba);
  await exigirEmpresa(slug);

  let corpo: ReactNode;
  if (aba === "fpd") {
    const resposta = await api<Record<string, unknown>>(slug, "/api/bonus-m10/dashboard-fpd/");
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const dados = resposta.dados;
    const itens = Array.isArray(dados)
      ? (dados as Array<Record<string, unknown>>)
      : ((dados.faturas || dados.contratos || dados.results || dados.resultados || []) as Array<
          Record<string, unknown>
        >);
    const kpis = Object.entries(dados).filter(
      ([, v]) => typeof v === "number" || typeof v === "string",
    );
    corpo = (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {kpis.length ? (
          <dl className="grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {kpis.slice(0, 9).map(([k, v]) => (
              <div key={k} className="rounded-lg border border-border bg-card px-3 py-2.5">
                <dt className="text-sm text-muted-foreground">{k.replaceAll("_", " ")}</dt>
                <dd className="mt-1 text-lg font-semibold">{String(v)}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <Lista itens={itens} />
      </div>
    );
  } else if (aba === "analise") {
    const logs = await api<{ logs?: unknown[]; results?: unknown[] } | unknown[]>(
      slug,
      "/api/bonus-m10/logs-fpd/",
    );
    if (!logs.ok) {
      if (logs.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (logs.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const dadosLogs = logs.dados as { logs?: unknown[]; results?: unknown[] };
    const itens = Array.isArray(logs.dados)
      ? (logs.dados as Array<Record<string, unknown>>)
      : (((dadosLogs.logs ?? dadosLogs.results) || []) as Array<Record<string, unknown>>);
    corpo = (
      <div className="flex min-h-0 flex-1 flex-col">
        <Lista itens={itens} />
      </div>
    );
  } else {
    const safras = await api<{ results?: unknown[] } | unknown[]>(slug, "/api/bonus-m10/safras/");
    if (!safras.ok) {
      if (safras.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (safras.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const itens = Array.isArray(safras.dados)
      ? (safras.dados as Array<Record<string, unknown>>)
      : (((safras.dados as { results?: unknown[] }).results || []) as Array<
          Record<string, unknown>
        >);
    const safraParam = Array.isArray(busca.safra) ? busca.safra[0] : busca.safra;
    const safraId =
      safraParam || (itens[0]?.id != null ? String(itens[0].id) : "");
    const dash = safraId
      ? await api<Record<string, unknown>>(
          slug,
          `/api/bonus-m10/dashboard-m10/?safra=${encodeURIComponent(safraId)}`,
        )
      : null;
    corpo = (
      <div className="flex min-h-0 flex-1 flex-col gap-3">
        {dash?.ok ? (
          <dl className="grid shrink-0 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(dash.dados)
              .filter(([, v]) => typeof v === "number" || typeof v === "string")
              .slice(0, 6)
              .map(([k, v]) => (
                <div key={k} className="rounded-lg border border-border bg-card px-3 py-2.5">
                  <dt className="text-sm text-muted-foreground">{k.replaceAll("_", " ")}</dt>
                  <dd className="mt-1 text-lg font-semibold">{String(v)}</dd>
                </div>
              ))}
          </dl>
        ) : null}
        <Lista itens={itens} />
      </div>
    );
  }

  return (
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        Bônus M10
      </h1>
      <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-border">
        {ABAS.map(({ valor, rotulo }) => {
          const href =
            valor === "m10" ? `/t/${slug}/bonus-m10` : `/t/${slug}/bonus-m10?aba=${valor}`;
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
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{corpo}</div>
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
