import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { AcoesApoia, FormUploadApoia } from "@/components/apoia/formularios";
import { chamarApi } from "@/lib/api";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";

export const metadata: Metadata = { title: "Apoia" };

type Parametros = Promise<{ slug: string }>;

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const [lista, diag] = await Promise.all([
    chamarApi<{ results?: unknown[] } | unknown[]>("/api/crm/fhub-apoia/list/", {
      token,
      empresa: slug,
    }),
    chamarApi<Record<string, unknown>>("/api/crm/fhub-apoia/diagnostico/", {
      token,
      empresa: slug,
    }),
  ]);

  if (!lista.ok) {
    if (lista.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (lista.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const itens = Array.isArray(lista.dados)
    ? (lista.dados as Array<Record<string, unknown>>)
    : (((lista.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Apoia</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Repositório de arquivos Apoia desta empresa.
        </p>
      </div>
      {diag.ok ? (
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.entries(diag.dados)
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
      <FormUploadApoia slug={slug} />
      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhum arquivo no Apoia.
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
                  {String(obj.titulo ?? obj.nome_original ?? `Arquivo #${obj.id ?? i + 1}`)}
                </p>
                <p className="text-muted-foreground">
                  {String(obj.ativo === false ? "Inativo" : obj.categoria ?? "—")}
                </p>
              </div>
              {obj.id != null ? <AcoesApoia slug={slug} id={String(obj.id)} /> : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function PaginaApoia({ params }: { params: Parametros }) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
