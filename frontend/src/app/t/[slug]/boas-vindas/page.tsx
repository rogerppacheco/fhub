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

export const metadata: Metadata = { title: "Boas Vindas" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "instalacoes" | "retornos";

type Item = {
  id?: number;
  telefone?: string;
  venda_id?: number;
  cliente_nome?: string;
  status_boas_vindas?: string | null;
  data_envio?: string;
  data_instalacao?: string;
  [chave: string]: unknown;
};

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba = abaRaw === "retornos" ? "retornos" : "instalacoes";
  await exigirEmpresa(slug);

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const caminho =
    aba === "retornos"
      ? "/api/crm/boas-vindas/retornos/"
      : "/api/crm/boas-vindas/instalacoes/";
  const resposta = await chamarApi<{ results?: Item[] } | Item[]>(caminho, {
    token,
    empresa: slug,
    tempoLimiteMs: 60_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }
  const itens = Array.isArray(resposta.dados) ? resposta.dados : (resposta.dados.results ?? []);

  let corpo: ReactNode;
  if (itens.length === 0) {
    corpo = (
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        {aba === "retornos" ? "Nenhum retorno de boas-vindas." : "Nenhuma instalação na fila."}
      </p>
    );
  } else {
    corpo = (
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {itens.slice(0, 100).map((item, i) => (
          <li
            key={String(item.id ?? `${item.telefone}-${i}`)}
            className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
          >
            <span className="font-medium">
              {item.cliente_nome || item.telefone || `Registro #${item.id ?? i}`}
            </span>
            <span className="text-muted-foreground">
              {item.status_boas_vindas || item.data_instalacao || item.data_envio || "—"}
              {item.venda_id ? ` · venda ${item.venda_id}` : ""}
            </span>
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Boas Vindas</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Instalações pós-venda e retornos dos clientes desta empresa.
        </p>
      </div>
      <nav className="flex gap-1 border-b border-border pb-px">
        {(
          [
            { valor: "instalacoes", rotulo: "Instalações" },
            { valor: "retornos", rotulo: "Retornos" },
          ] as const
        ).map(({ valor, rotulo }) => {
          const href =
            valor === "instalacoes"
              ? `/t/${slug}/boas-vindas`
              : `/t/${slug}/boas-vindas?aba=${valor}`;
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
      {corpo}
    </div>
  );
}

export default function PaginaBoasVindas({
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
