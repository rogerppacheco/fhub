import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelPerformance } from "@/components/performance/painel-performance";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Performance" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "hoje" | "semana" | "mes" | "gestao" | "atuacao";

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: "hoje", rotulo: "Hoje" },
  { valor: "semana", rotulo: "Semanal" },
  { valor: "mes", rotulo: "Mensal" },
  { valor: "gestao", rotulo: "Gestão" },
  { valor: "atuacao", rotulo: "Atuação em Campo" },
];

const FILTROS = [
  "canal",
  "cluster",
  "supervisor",
  "vendedor_ativo",
  "mes_referencia",
  "semana_segunda",
  "gestao_visao",
  "gestao_tipo",
] as const;

function abaValida(v: unknown): Aba {
  const s = Array.isArray(v) ? v[0] : v;
  if (ABAS.some((a) => a.valor === s)) return s as Aba;
  return "hoje";
}

function textoBusca(busca: Record<string, string | string[] | undefined>, chave: string) {
  const v = busca[chave];
  return String(Array.isArray(v) ? v[0] : v || "").trim();
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaValida(busca.aba);
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const filtros: Record<string, string> = {};
  for (const chave of FILTROS) {
    const v = textoBusca(busca, chave);
    if (v) filtros[chave] = v;
  }

  let painel: Record<string, unknown> | null = null;
  let atuacao: Record<string, unknown> | null = null;
  let corpo: ReactNode;

  if (aba === "atuacao") {
    const qs = new URLSearchParams();
    if (filtros.supervisor) qs.set("supervisor", filtros.supervisor);
    if (filtros.canal) qs.set("canais", filtros.canal);
    const resposta = await chamarApi<Record<string, unknown>>(
      `/api/crm/atuacao-campo/${qs.toString() ? `?${qs}` : ""}`,
      { token, empresa: slug, tempoLimiteMs: 90_000 },
    );
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    atuacao = resposta.dados;
  } else {
    const qs = new URLSearchParams(filtros);
    const resposta = await chamarApi<Record<string, unknown>>(
      `/api/crm/performance-painel/${qs.toString() ? `?${qs}` : ""}`,
      { token, empresa: slug, tempoLimiteMs: 90_000 },
    );
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    painel = resposta.dados;
  }

  corpo = (
    <PainelPerformance slug={slug} aba={aba} filtros={filtros} painel={painel} atuacao={atuacao} />
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Performance</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Painel de vendas por período, gestão, atuação em campo e automação WhatsApp.
        </p>
      </div>
      <nav className="flex gap-1 overflow-x-auto border-b border-border pb-px">
        {ABAS.map(({ valor, rotulo }) => {
          const q = new URLSearchParams(filtros);
          if (valor !== "hoje") q.set("aba", valor);
          const href = q.toString()
            ? `/t/${slug}/performance?${q}`
            : `/t/${slug}/performance`;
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

export default function PaginaPerformance({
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
