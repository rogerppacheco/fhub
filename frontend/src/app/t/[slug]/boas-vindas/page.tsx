import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelBoasVindas } from "@/components/boas-vindas/painel";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { chamarApi } from "@/lib/api";
import { hojeIsoSP } from "@/lib/datas";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Boas Vindas" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "instalacoes" | "retornos";

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  await exigirEmpresa(slug);

  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba = abaRaw === "retornos" ? "retornos" : "instalacoes";
  const data =
    (Array.isArray(busca.data) ? busca.data[0] : busca.data) || hojeIsoSP();

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const caminho =
    aba === "retornos"
      ? "/api/crm/boas-vindas/retornos/"
      : `/api/crm/boas-vindas/instalacoes/?data=${encodeURIComponent(data)}`;
  const [listaRes, statusRes, filaRes] = await Promise.all([
    chamarApi<{ items?: unknown[]; results?: unknown[] } | unknown[]>(caminho, {
      token,
      empresa: slug,
      tempoLimiteMs: 60_000,
    }),
    chamarApi<{ items?: Array<{ codigo: string; nome: string }> }>(
      "/api/crm/boas-vindas/status/",
      { token, empresa: slug },
    ),
    aba === "instalacoes"
      ? chamarApi<Record<string, unknown>>(
          `/api/crm/boas-vindas/fila-status/?data=${encodeURIComponent(data)}`,
          { token, empresa: slug },
        )
      : Promise.resolve({ ok: true as const, dados: {} }),
  ]);

  if (!listaRes.ok) {
    if (listaRes.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (listaRes.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const dadosLista = listaRes.dados as { items?: unknown[]; results?: unknown[] };
  const itens = Array.isArray(listaRes.dados)
    ? listaRes.dados
    : (dadosLista.items ?? dadosLista.results ?? []);
  const statusOpcoes = statusRes.ok
    ? ((statusRes.dados.items || []) as Array<{ codigo: string; nome: string }>)
    : [];
  const filaStatus = filaRes.ok ? (filaRes.dados as Record<string, unknown>) : null;

  const corpo: ReactNode = (
    <PainelBoasVindas
      slug={slug}
      aba={aba}
      data={data}
      itens={itens as Array<Record<string, unknown>>}
      statusOpcoes={statusOpcoes}
      filaStatus={filaStatus}
    />
  );

  return (
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        Boas-vindas
      </h1>
      <nav className="flex shrink-0 gap-1 border-b border-border">
        {(
          [
            ["instalacoes", "Instalações"],
            ["retornos", "Retornos"],
          ] as const
        ).map(([valor, rotulo]) => {
          const qs = new URLSearchParams();
          if (valor === "retornos") qs.set("aba", "retornos");
          if (valor === "instalacoes") qs.set("data", data);
          return (
            <Link
              key={valor}
              href={`/t/${slug}/boas-vindas?${qs}`}
              aria-current={aba === valor ? "page" : undefined}
              className={cn(
                CLASSE_ABA_OPERACAO,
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
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{corpo}</div>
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
