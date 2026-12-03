import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { FormConfirmacaoDia, FormMarcarPresenca } from "@/components/presenca/formularios";
import { chamarApi } from "@/lib/api";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Presença" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "equipe" | "todos" | "segunda";

function inicioSemanaIso(ref?: string) {
  const base = ref ? new Date(`${ref}T12:00:00`) : new Date();
  const dia = base.getDay();
  const diff = dia === 0 ? -6 : 1 - dia;
  base.setDate(base.getDate() + diff);
  return base.toISOString().slice(0, 10);
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba =
    abaRaw === "todos" ? "todos" : abaRaw === "segunda" ? "segunda" : "equipe";
  const colaboradorRaw = Array.isArray(busca.colaborador) ? busca.colaborador[0] : busca.colaborador;
  const semanaRaw = Array.isArray(busca.semana) ? busca.semana[0] : busca.semana;
  const semana = inicioSemanaIso(typeof semanaRaw === "string" ? semanaRaw : undefined);

  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  if (aba === "segunda") {
    const resposta = await chamarApi<Record<string, unknown>>(`/api/crm/painel-segunda/?semana=${semana}`, {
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
    const lista = Array.isArray(dados)
      ? dados
      : Array.isArray((dados as { resultados?: unknown[] }).resultados)
        ? ((dados as { resultados: unknown[] }).resultados as unknown[])
        : Array.isArray((dados as { items?: unknown[] }).items)
          ? ((dados as { items: unknown[] }).items as unknown[])
          : Array.isArray((dados as { colaboradores?: unknown[] }).colaboradores)
            ? ((dados as { colaboradores: unknown[] }).colaboradores as unknown[])
            : null;

    return (
      <Shell slug={slug} aba={aba} semana={semana}>
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-sm">
            Semana (segunda)
            <input
              className="mt-1 block h-10 rounded-lg border border-border bg-background px-3 text-sm"
              type="date"
              name="semana"
              defaultValue={semana}
              form="filtro-semana"
            />
          </label>
          <form id="filtro-semana" action={`/t/${slug}/presenca`} method="get">
            <input type="hidden" name="aba" value="segunda" />
            <button
              formAction={`/t/${slug}/presenca?aba=segunda&semana=${semana}`}
              className="hidden"
              aria-hidden
            />
          </form>
          <Link
            href={`/t/${slug}/presenca?aba=segunda&semana=${semana}`}
            className="rounded-lg border border-border px-3 py-2 text-sm"
          >
            Atualizar
          </Link>
          <nav className="flex gap-2 text-sm">
            <Link
              href={`/t/${slug}/presenca?aba=segunda&semana=${addDays(semana, -7)}`}
              className="underline underline-offset-4"
            >
              Semana anterior
            </Link>
            <Link
              href={`/t/${slug}/presenca?aba=segunda&semana=${addDays(semana, 7)}`}
              className="underline underline-offset-4"
            >
              Próxima semana
            </Link>
          </nav>
        </div>
        <FormConfirmacaoDia slug={slug} />
        {lista ? (
          <ListaGenerica itens={lista as Array<Record<string, unknown>>} />
        ) : (
          <pre className="overflow-auto rounded-2xl border border-border bg-card p-4 text-xs">
            {JSON.stringify(dados, null, 2)}
          </pre>
        )}
      </Shell>
    );
  }

  const caminho =
    aba === "todos"
      ? "/api/presenca/todos-usuarios/?participa_controle_presenca=true"
      : "/api/presenca/minha-equipe/?participa_controle_presenca=true";
  const [usuariosResp, motivosResp] = await Promise.all([
    chamarApi<{ results?: unknown[] } | unknown[]>(caminho, { token, empresa: slug, tempoLimiteMs: 60_000 }),
    chamarApi<{ results?: unknown[] } | unknown[]>("/api/presenca/motivos/", { token, empresa: slug }),
  ]);
  if (!usuariosResp.ok) {
    if (usuariosResp.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (usuariosResp.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }
  const usuarios = Array.isArray(usuariosResp.dados)
    ? (usuariosResp.dados as Array<Record<string, unknown>>)
    : (((usuariosResp.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);
  const motivos = motivosResp.ok
    ? Array.isArray(motivosResp.dados)
      ? (motivosResp.dados as Array<Record<string, unknown>>)
      : (((motivosResp.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>)
    : [];

  const colaboradorId =
    typeof colaboradorRaw === "string" && colaboradorRaw
      ? colaboradorRaw
      : String(usuarios[0]?.id ?? usuarios[0]?.user_id ?? "");

  let registros: Array<Record<string, unknown>> = [];
  if (colaboradorId) {
    const reg = await chamarApi<{ results?: unknown[] } | unknown[]>(
      `/api/presenca/registros/?colaborador=${colaboradorId}`,
      { token, empresa: slug },
    );
    if (reg.ok) {
      registros = Array.isArray(reg.dados)
        ? (reg.dados as Array<Record<string, unknown>>)
        : (((reg.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);
    }
  }

  return (
    <Shell slug={slug} aba={aba}>
      <div className="grid gap-4 lg:grid-cols-[240px_1fr]">
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {usuarios.length === 0 ? (
            <li className="px-4 py-6 text-sm text-muted-foreground">Nenhum colaborador.</li>
          ) : (
            usuarios.slice(0, 200).map((u, i) => {
              const id = String(u.id ?? u.user_id ?? i);
              return (
                <li key={id}>
                  <Link
                    href={`/t/${slug}/presenca?aba=${aba}&colaborador=${id}`}
                    className={cn(
                      "block px-4 py-3 text-sm",
                      colaboradorId === id ? "bg-muted font-medium" : "hover:bg-muted/60",
                    )}
                  >
                    {String(u.nome ?? u.colaborador_nome ?? u.username ?? `User #${id}`)}
                  </Link>
                </li>
              );
            })
          )}
        </ul>
        <div className="flex flex-col gap-4">
          {colaboradorId ? (
            <FormMarcarPresenca slug={slug} colaboradorId={colaboradorId} motivos={motivos} />
          ) : null}
          <ListaGenerica itens={registros} />
        </div>
      </div>
    </Shell>
  );
}

function addDays(iso: string, days: number) {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function ListaGenerica({ itens }: { itens: Array<Record<string, unknown>> }) {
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
            {String(
              obj.colaborador_nome ??
                obj.nome ??
                obj.username ??
                obj.data ??
                `Item #${obj.id ?? i + 1}`,
            )}
          </span>
          <span className="text-muted-foreground">
            {String(obj.status_label ?? obj.status ?? obj.presente ?? obj.dia ?? "—")}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Shell({
  slug,
  aba,
  semana,
  children,
}: {
  slug: string;
  aba: Aba;
  semana?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Presença</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Minha equipe, todos os usuários e Painel Segunda desta empresa.
          {semana ? ` Semana de ${semana}.` : ""}
        </p>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {(
          [
            { valor: "equipe", rotulo: "Minha Equipe" },
            { valor: "todos", rotulo: "Todos os Usuários" },
            { valor: "segunda", rotulo: "Painel Segunda" },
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
