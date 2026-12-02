import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const metadata: Metadata = { title: "Governança" };

type Parametros = Promise<{ slug: string }>;

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>(
    "/api/contas-servico-pap/",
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

  const atalhos = [
    { rotulo: "Usuários", caminho: "/usuarios" },
    { rotulo: "Cadastros", caminho: "/cadastros" },
    { rotulo: "Comissão", caminho: "/comissao" },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Governança</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Contas PAP e atalhos de administração desta empresa.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {atalhos.map((a) => (
          <Link
            key={a.caminho}
            href={`/t/${slug}${a.caminho}`}
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium hover:bg-muted"
          >
            {a.rotulo}
          </Link>
        ))}
      </div>

      <section aria-labelledby="titulo-pap">
        <h2 id="titulo-pap" className="text-base font-semibold">
          Contas de serviço PAP
        </h2>
        {itens.length === 0 ? (
          <p className="mt-3 rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
            Nenhuma conta PAP nesta empresa.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {itens.slice(0, 100).map((item, i) => {
              const obj = (item ?? {}) as Record<string, unknown>;
              return (
                <li key={String(obj.id ?? i)} className="flex justify-between gap-2 px-4 py-3 text-sm">
                  <span className="font-medium">
                    {String(obj.matricula ?? obj.funcao ?? `Conta #${obj.id ?? i + 1}`)}
                  </span>
                  <span className="text-muted-foreground">{String(obj.funcao ?? "—")}</span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function PaginaGovernanca({ params }: { params: Parametros }) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
