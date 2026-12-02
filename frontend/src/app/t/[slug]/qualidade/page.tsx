import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Qualidade" };

type Parametros = PageProps<"/t/[slug]/qualidade">["params"];

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi<Record<string, unknown>>("/api/qualidade/dashboard/", {
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const dados = resposta.dados;
  const entradas = Object.entries(dados).filter(
    ([, v]) => typeof v === "number" || typeof v === "string",
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Qualidade</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Painel FPD / qualidade desta empresa. APIs já exigem tenant.
        </p>
      </div>
      {entradas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Dashboard sem métricas numéricas neste momento.
        </p>
      ) : (
        <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {entradas.slice(0, 12).map(([chave, valor]) => (
            <div key={chave} className="rounded-2xl border border-border bg-card p-4">
              <dt className="text-sm text-muted-foreground">{chave.replaceAll("_", " ")}</dt>
              <dd className="mt-1 text-lg font-semibold">{String(valor)}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export default function PaginaQualidade({ params }: PageProps<"/t/[slug]/qualidade">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}