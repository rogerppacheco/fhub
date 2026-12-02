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

export const metadata: Metadata = { title: "Vertical" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "lista" | "dashboard";

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba = abaRaw === "dashboard" ? "dashboard" : "lista";
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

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
        {entradas.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
            Dashboard CDOI sem métricas.
          </p>
        ) : (
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {entradas.slice(0, 12).map(([k, v]) => (
              <div key={k} className="rounded-2xl border border-border bg-card p-4">
                <dt className="text-sm text-muted-foreground">{k.replaceAll("_", " ")}</dt>
                <dd className="mt-1 text-lg font-semibold">{String(v)}</dd>
              </div>
            ))}
          </dl>
        )}
      </Shell>
    );
  }

  const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>(
    "/api/crm/cdoi/listar/",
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
      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhuma solicitação CDOI.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {itens.slice(0, 100).map((obj, i) => (
            <li key={String(obj.id ?? i)} className="flex justify-between gap-2 px-4 py-3 text-sm">
              <span className="font-medium">
                {String(obj.nome_condominio ?? obj.titulo ?? `CDOI #${obj.id ?? i + 1}`)}
              </span>
              <span className="text-muted-foreground">{String(obj.status ?? "—")}</span>
            </li>
          ))}
        </ul>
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
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Vertical</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Solicitações CDOI e dashboard desta empresa.
        </p>
      </div>
      <nav className="flex gap-1 border-b border-border pb-px">
        {(
          [
            { valor: "lista", rotulo: "Solicitações" },
            { valor: "dashboard", rotulo: "Dashboard" },
          ] as const
        ).map(({ valor, rotulo }) => {
          const href =
            valor === "lista" ? `/t/${slug}/vertical` : `/t/${slug}/vertical?aba=${valor}`;
          return (
            <Link
              key={valor}
              href={href}
              aria-current={aba === valor ? "page" : undefined}
              className={cn(
                "border-b-2 px-3 py-2 text-sm font-medium",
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
