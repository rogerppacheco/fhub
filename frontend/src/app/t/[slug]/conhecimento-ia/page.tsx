import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import {
  AcoesDoc,
  AcoesUrl,
  FormAddUrl,
  FormUploadDoc,
} from "@/components/conhecimento-ia/formularios";
import { chamarApi } from "@/lib/api";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Conhecimento IA" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "docs" | "urls";

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba = abaRaw === "urls" ? "urls" : "docs";
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const caminho =
    aba === "urls" ? "/api/crm/conhecimento-ia/urls/" : "/api/crm/conhecimento-ia/list/";
  const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>(caminho, {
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
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Conhecimento IA</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Documentos e URLs da base de conhecimento da IA desta empresa.
        </p>
      </div>
      <nav className="flex gap-1 border-b border-border pb-px">
        {(
          [
            { valor: "docs", rotulo: "Documentos" },
            { valor: "urls", rotulo: "URLs" },
          ] as const
        ).map(({ valor, rotulo }) => {
          const href =
            valor === "docs"
              ? `/t/${slug}/conhecimento-ia`
              : `/t/${slug}/conhecimento-ia?aba=${valor}`;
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
      {aba === "docs" ? <FormUploadDoc slug={slug} /> : <FormAddUrl slug={slug} />}
      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          {aba === "urls" ? "Nenhuma URL cadastrada." : "Nenhum documento na base."}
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
                  {String(obj.titulo ?? obj.url ?? obj.nome_original ?? `Item #${obj.id ?? i + 1}`)}
                </p>
                <p className="text-muted-foreground">
                  {String(obj.ativo === false ? "Inativo" : obj.status ?? "—")}
                </p>
              </div>
              {obj.id != null ? (
                aba === "urls" ? (
                  <AcoesUrl slug={slug} id={String(obj.id)} />
                ) : (
                  <AcoesDoc slug={slug} id={String(obj.id)} />
                )
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function PaginaConhecimentoIa({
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
