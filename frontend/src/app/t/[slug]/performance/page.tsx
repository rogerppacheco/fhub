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

export const metadata: Metadata = { title: "Performance" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "hoje" | "semana" | "mes" | "gestao" | "atuacao";

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: "hoje", rotulo: "Hoje" },
  { valor: "semana", rotulo: "Semanal" },
  { valor: "mes", rotulo: "Mensal" },
  { valor: "gestao", rotulo: "Gestão" },
  { valor: "atuacao", rotulo: "Atuação em Campo" },
];

function abaValida(v: unknown): Aba {
  const s = Array.isArray(v) ? v[0] : v;
  if (ABAS.some((a) => a.valor === s)) return s as Aba;
  return "hoje";
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaValida(busca.aba);
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi<Record<string, unknown>>(
    `/api/crm/performance-painel/?periodo=${encodeURIComponent(aba)}`,
    { token, empresa: slug, tempoLimiteMs: 60_000 },
  );
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const dados = resposta.dados ?? {};
  const entradas = Object.entries(dados).filter(
    ([, v]) => typeof v === "number" || typeof v === "string" || typeof v === "boolean",
  );
  const listas = Object.entries(dados).filter(([, v]) => Array.isArray(v)) as Array<
    [string, Array<Record<string, unknown>>]
  >;

  let corpo: ReactNode = (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Link
          href={`/t/${slug}/performance/exportar?periodo=${aba}`}
          className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted"
        >
          Excel
        </Link>
      </div>
      {entradas.length === 0 && listas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Painel sem métricas neste período.
        </p>
      ) : null}
      {entradas.length > 0 ? (
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {entradas.slice(0, 12).map(([chave, valor]) => (
            <div key={chave} className="rounded-2xl border border-border bg-card p-4">
              <dt className="text-sm text-muted-foreground">{chave.replaceAll("_", " ")}</dt>
              <dd className="mt-1 text-lg font-semibold">{String(valor)}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {listas.map(([nome, itens]) => (
        <section key={nome} className="space-y-2">
          <h2 className="text-sm font-semibold text-muted-foreground">{nome.replaceAll("_", " ")}</h2>
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {itens.slice(0, 50).map((item, i) => (
              <li key={String(item.id ?? item.vendedor_id ?? i)} className="flex justify-between gap-2 px-4 py-3 text-sm">
                <span className="font-medium">
                  {String(item.vendedor_nome || item.nome || item.username || `#${i + 1}`)}
                </span>
                <span className="text-muted-foreground">
                  {String(item.total ?? item.vendas ?? item.qtd ?? item.valor ?? "—")}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Performance</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Painel por período e gestão de disparos desta empresa.
        </p>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {ABAS.map(({ valor, rotulo }) => {
          const href =
            valor === "hoje" ? `/t/${slug}/performance` : `/t/${slug}/performance?aba=${valor}`;
          return (
            <Link
              key={valor}
              href={href}
              aria-current={aba === valor ? "page" : undefined}
              className={cn(
                "shrink-0 border-b-2 px-3 py-2 text-sm font-medium",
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

export default function PaginaPerformance({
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
