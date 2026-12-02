import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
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
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        Nenhum registro.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {itens.slice(0, 100).map((obj, i) => (
        <li key={String(obj.id ?? i)} className="flex justify-between gap-2 px-4 py-3 text-sm">
          <span className="font-medium">
            {String(obj.mes_referencia ?? obj.nome ?? obj.os ?? obj.contrato ?? `Item #${obj.id ?? i + 1}`)}
          </span>
          <span className="text-muted-foreground">
            {String(obj.total_instalados ?? obj.total_elegivel_bonus ?? obj.status ?? "—")}
          </span>
        </li>
      ))}
    </ul>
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
      : ((dados.contratos || dados.results || dados.resultados || []) as Array<Record<string, unknown>>);
    const kpis = Object.entries(dados).filter(
      ([, v]) => typeof v === "number" || typeof v === "string",
    );
    corpo = (
      <div className="flex flex-col gap-4">
        {kpis.length ? (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {kpis.slice(0, 9).map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-border bg-card p-4">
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
    const logs = await api<{ results?: unknown[] } | unknown[]>(slug, "/api/bonus-m10/logs-fpd/");
    if (!logs.ok) {
      if (logs.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (logs.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const itens = Array.isArray(logs.dados)
      ? (logs.dados as Array<Record<string, unknown>>)
      : (((logs.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);
    corpo = <Lista itens={itens} />;
  } else {
    const [safras, dash] = await Promise.all([
      api<{ results?: unknown[] } | unknown[]>(slug, "/api/bonus-m10/safras/"),
      api<Record<string, unknown>>(slug, "/api/bonus-m10/dashboard-m10/"),
    ]);
    if (!safras.ok) {
      if (safras.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (safras.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const itens = Array.isArray(safras.dados)
      ? (safras.dados as Array<Record<string, unknown>>)
      : (((safras.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);
    corpo = (
      <div className="flex flex-col gap-4">
        {dash.ok ? (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(dash.dados)
              .filter(([, v]) => typeof v === "number" || typeof v === "string")
              .slice(0, 6)
              .map(([k, v]) => (
                <div key={k} className="rounded-2xl border border-border bg-card p-4">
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
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Bônus M10</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Safras M-10, FPD e análise de buscas/importações desta empresa.
        </p>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {ABAS.map(({ valor, rotulo }) => {
          const href =
            valor === "m10" ? `/t/${slug}/bonus-m10` : `/t/${slug}/bonus-m10?aba=${valor}`;
          return (
            <Link
              key={valor}
              href={href}
              aria-current={aba === valor ? "page" : undefined}
              className={cn(
                "shrink-0 border-b-2 px-3 py-2 text-sm font-medium whitespace-nowrap",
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
      {corpo}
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
