import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { BuscaAntecipar } from "@/components/antecipar/busca-solicitar";
import { FormConfigAntecipar } from "@/components/antecipar/form-config";
import { PainelHistoricoAntecipar } from "@/components/antecipar/painel-historico";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Antecipar Instalação" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "solicitar" | "config" | "historico";

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: "solicitar", rotulo: "Solicitar" },
  { valor: "config", rotulo: "Configuração" },
  { valor: "historico", rotulo: "Histórico" },
];

function abaValida(v: unknown): Aba {
  const s = Array.isArray(v) ? v[0] : v;
  if (s === "config" || s === "historico" || s === "solicitar") return s;
  return "solicitar";
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaValida(busca.aba);
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  let corpo: ReactNode;
  if (aba === "config") {
    const resposta = await chamarApi<Record<string, unknown>>("/api/crm/antecipar-instalacao/config/", {
      token,
      empresa: slug,
    });
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    corpo = <FormConfigAntecipar slug={slug} config={resposta.dados} />;
  } else if (aba === "historico") {
    const resposta = await chamarApi<{ results?: unknown[] } | unknown[]>(
      "/api/crm/antecipar-instalacao/historico/",
      { token, empresa: slug, tempoLimiteMs: 60_000 },
    );
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const itens = Array.isArray(resposta.dados)
      ? (resposta.dados as Array<Record<string, unknown>>)
      : (((resposta.dados as { results?: unknown[] }).results || []) as Array<Record<string, unknown>>);
    corpo = <PainelHistoricoAntecipar slug={slug} itens={itens} />;
  } else {
    corpo = <BuscaAntecipar slug={slug} />;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Antecipar Instalação</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Solicitações, configuração e histórico de antecipação desta empresa.
        </p>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {ABAS.map(({ valor, rotulo }) => {
          const href =
            valor === "solicitar"
              ? `/t/${slug}/antecipar-instalacao`
              : `/t/${slug}/antecipar-instalacao?aba=${valor}`;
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
      {corpo}
    </div>
  );
}

export default function PaginaAntecipar({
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
