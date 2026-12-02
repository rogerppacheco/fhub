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

export const metadata: Metadata = { title: "Presença" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "equipe" | "todos" | "segunda";

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba =
    abaRaw === "todos" ? "todos" : abaRaw === "segunda" ? "segunda" : "equipe";
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const caminho =
    aba === "todos"
      ? "/api/presenca/todos-usuarios/"
      : aba === "segunda"
        ? "/api/presenca/confirmacao-dia/"
        : "/api/presenca/minha-equipe/";

  const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>(caminho, {
    token,
    empresa: slug,
    tempoLimiteMs: 60_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    // fallback registros
    const fallback = await chamarApi<{ results?: unknown[] } | unknown[]>(
      "/api/presenca/registros/",
      { token, empresa: slug },
    );
    if (!fallback.ok) return <AvisoDeListagem motivo="indisponivel" />;
    const itensFb = Array.isArray(fallback.dados)
      ? (fallback.dados as Array<Record<string, unknown>>)
      : (((fallback.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);
    return (
      <Shell slug={slug} aba={aba}>
        <Lista itens={itensFb} />
      </Shell>
    );
  }

  const itens = Array.isArray(resposta.dados)
    ? (resposta.dados as Array<Record<string, unknown>>)
    : (((resposta.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);

  return (
    <Shell slug={slug} aba={aba}>
      <Lista itens={itens} />
    </Shell>
  );
}

function Lista({ itens }: { itens: Array<Record<string, unknown>> }) {
  if (!itens.length) {
    return (
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        Nenhum registro de presença.
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {itens.slice(0, 100).map((obj, i) => (
        <li key={String(obj.id ?? obj.user_id ?? i)} className="flex justify-between gap-2 px-4 py-3 text-sm">
          <span className="font-medium">
            {String(
              obj.colaborador_nome ??
                obj.nome ??
                obj.username ??
                obj.colaborador ??
                `Registro #${obj.id ?? i + 1}`,
            )}
          </span>
          <span className="text-muted-foreground">
            {String(obj.status_label ?? obj.status ?? obj.presente ?? obj.data ?? "—")}
          </span>
        </li>
      ))}
    </ul>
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
        <h1 className="text-2xl font-semibold tracking-tight">Presença</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Equipe, todos os usuários e painel de confirmação do dia desta empresa.
        </p>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {(
          [
            { valor: "equipe", rotulo: "Minha Equipe" },
            { valor: "todos", rotulo: "Todos os Usuários" },
            { valor: "segunda", rotulo: "Painel / Confirmação do dia" },
          ] as const
        ).map(({ valor, rotulo }) => {
          const href =
            valor === "equipe" ? `/t/${slug}/presenca` : `/t/${slug}/presenca?aba=${valor}`;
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
      {children}
    </div>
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
