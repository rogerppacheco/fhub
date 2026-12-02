import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Presença" };

type Parametros = Promise<{ slug: string }>;

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>(
    "/api/presenca/registros/",
    { token, empresa: slug },
  );
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const itens = Array.isArray(resposta.dados)
    ? resposta.dados
    : ((resposta.dados as { results?: unknown[] })?.results ?? []);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Presença</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Registros de presença e RH desta empresa.
        </p>
      </div>
      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhum registro de presença.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {itens.slice(0, 100).map((item, i) => {
            const obj = (item ?? {}) as Record<string, unknown>;
            return (
              <li key={String(obj.id ?? i)} className="flex justify-between gap-2 px-4 py-3 text-sm">
                <span className="font-medium">
                  {String(obj.colaborador_nome ?? obj.colaborador ?? obj.id ?? `Registro #${i + 1}`)}
                </span>
                <span className="text-muted-foreground">{String(obj.data ?? "—")}</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function PaginaPresenca({ params }: { params: Parametros }) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
