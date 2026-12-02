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

export const metadata: Metadata = { title: "Controle de TTs" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "controle" | "mes";

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba = abaRaw === "mes" ? "mes" : "controle";
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const qs = aba === "mes" ? "?visao=mes" : "";
  const resposta = await chamarApi<unknown>(`/api/crm/controle-tts/${qs}`, {
    token,
    empresa: slug,
    tempoLimiteMs: 60_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const dados = resposta.dados;
  const itens: Array<Record<string, unknown>> = Array.isArray(dados)
    ? (dados as Array<Record<string, unknown>>)
    : Array.isArray((dados as { results?: unknown[] } | null)?.results)
      ? (((dados as { results: unknown[] }).results) as Array<Record<string, unknown>>)
      : Array.isArray((dados as { tts?: unknown[] } | null)?.tts)
        ? (((dados as { tts: unknown[] }).tts) as Array<Record<string, unknown>>)
        : dados && typeof dados === "object"
          ? Object.entries(dados as Record<string, unknown>)
              .filter(([, v]) => typeof v === "number" || typeof v === "string")
              .map(([k, v]) => ({ matricula: k, valor: v }) as Record<string, unknown>)
          : [];

  let corpo: ReactNode;
  if (itens.length === 0) {
    corpo = (
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        Nenhum TT listado neste momento.
      </p>
    );
  } else {
    corpo = (
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {itens.slice(0, 100).map((obj, i) => (
          <li key={String(obj.id ?? obj.matricula_vendedor ?? obj.matricula ?? i)} className="flex justify-between gap-2 px-4 py-3 text-sm">
            <span className="font-medium">
              {String(obj.matricula_vendedor ?? obj.matricula ?? obj.nome ?? `TT #${i + 1}`)}
            </span>
            <span className="text-muted-foreground">
              {String(obj.status ?? obj.tratado ?? obj.valor ?? obj.credito ?? "—")}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Controle de TTs</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Tratamento e crédito de TTs desta empresa.
        </p>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {(
          [
            { valor: "controle", rotulo: "Controle de TT's" },
            { valor: "mes", rotulo: "Mês atual – tratado" },
          ] as const
        ).map(({ valor, rotulo }) => {
          const href =
            valor === "controle"
              ? `/t/${slug}/controle-tts`
              : `/t/${slug}/controle-tts?aba=${valor}`;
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

export default function PaginaControleTTs({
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
