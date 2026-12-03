import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { AcoesCdoi, FormNovaCdoi } from "@/components/vertical/formularios";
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
        <FormNovaCdoi slug={slug} />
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
        <form className="flex flex-wrap gap-2" action={`/t/${slug}/vertical`} method="get">
          <input type="hidden" name="aba" value="cnpj" />
          <input
            name="uf"
            defaultValue={uf}
            placeholder="UF"
            className="h-10 w-20 rounded-lg border border-border bg-background px-3 text-sm"
          />
          <input
            name="municipio"
            defaultValue={municipio}
            placeholder="Município"
            className="h-10 rounded-lg border border-border bg-background px-3 text-sm"
          />
          <button type="submit" className="rounded-lg border border-border px-3 text-sm">
            Filtrar
          </button>
        </form>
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
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhuma solicitação CDOI.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {itens.slice(0, 100).map((obj, i) => (
            <li
              key={String(obj.id ?? i)}
              className="flex flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-medium">
                  {String(obj.nome_condominio ?? obj.titulo ?? `CDOI #${obj.id ?? i + 1}`)}
                </p>
                <p className="text-muted-foreground">{String(obj.status ?? "—")}</p>
              </div>
              {obj.id != null ? <AcoesCdoi slug={slug} id={String(obj.id)} /> : null}
            </li>
          ))}
        </ul>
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
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        {vazia}
      </p>
    );
  }
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
      {itens.slice(0, 100).map((obj, i) => (
        <li key={String(obj.id ?? i)} className="flex justify-between gap-2 px-4 py-3 text-sm">
          <span className="font-medium">{titulo(obj)}</span>
          <span className="text-muted-foreground">{extra(obj)}</span>
        </li>
      ))}
    </ul>
  );
}

function Shell({ slug, aba, children }: { slug: string; aba: Aba; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Vertical / CDOI</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Dashboard, solicitações, CNPJ e configuração desta empresa.
        </p>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border pb-px">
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
