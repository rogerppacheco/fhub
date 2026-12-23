import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelPerformance, type AbaPerformance } from "@/components/performance/painel-performance";
import { chamarApi } from "@/lib/api";
import { CASCA_OPERACAO } from "@/lib/classes-operacao";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";

export const metadata: Metadata = { title: "Performance" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

const ABAS_VALIDAS: AbaPerformance[] = ["hoje", "semana", "mes", "gestao", "atuacao"];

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

function abaValida(v: unknown): AbaPerformance {
  const s = Array.isArray(v) ? v[0] : v;
  if (ABAS_VALIDAS.includes(s as AbaPerformance)) return s as AbaPerformance;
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

  return (
    <div className={CASCA_OPERACAO}>
      <PainelPerformance slug={slug} aba={aba} filtros={filtros} painel={painel} atuacao={atuacao} />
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
