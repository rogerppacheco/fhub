import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Controle de TTs" };

type Parametros = Promise<{ slug: string }>;

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi<unknown>("/api/crm/controle-tts/", {
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const dados = resposta.dados;
  const itens = Array.isArray(dados)
    ? dados
    : Array.isArray((dados as { results?: unknown[] } | null)?.results)
      ? ((dados as { results: unknown[] }).results)
      : dados
        ? [dados]
        : [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Controle de TTs</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Tratamento e crédito de TTs desta empresa.
        </p>
      </div>
      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhum TT listado neste momento.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {itens.slice(0, 100).map((item, i) => {
            const obj = (item ?? {}) as Record<string, unknown>;
            return (
              <li key={String(obj.id ?? obj.matricula_vendedor ?? i)} className="px-4 py-3 text-sm">
                <span className="font-medium">
                  {String(obj.matricula_vendedor ?? obj.matricula ?? obj.nome ?? `TT #${i + 1}`)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function PaginaControleTTs({ params }: { params: Parametros }) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
