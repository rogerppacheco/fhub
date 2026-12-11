import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelControleTts } from "@/components/controle-tts/painel-controle-tts";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/components/ui/barra-filtros";
import { chamarApi } from "@/lib/api";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { exigirEmpresa } from "@/lib/sessao";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Controle de TTs" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "controle" | "mes";

type Item = {
  matricula_vendedor: string;
  ultima_venda?: string | null;
  dias_sem_vender?: number | null;
};

function hojeIsoLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function mesIsoLocal() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function diasNoMesAtual() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const abaRaw = Array.isArray(busca.aba) ? busca.aba[0] : busca.aba;
  const aba: Aba = abaRaw === "mes" ? "mes" : "controle";
  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const mes = mesIsoLocal();
  const [lista, tratado, proximoResp] = await Promise.all([
    chamarApi<{ data_referencia?: string; itens?: Item[] }>("/api/crm/controle-tts/", {
      token,
      empresa: slug,
      tempoLimiteMs: 60_000,
    }),
    chamarApi<{ marcacoes?: Array<{ matricula_vendedor: string; data: string; tipo: string }> }>(
      `/api/crm/controle-tts/tratado/?mes=${encodeURIComponent(mes)}`,
      { token, empresa: slug, tempoLimiteMs: 60_000 },
    ),
    chamarApi<{ proximo?: Item | null }>("/api/crm/controle-tts/proximo/", {
      token,
      empresa: slug,
    }),
  ]);

  for (const r of [lista, tratado, proximoResp]) {
    if (!r.ok) {
      if (r.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (r.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
  }

  const dadosLista = (lista.dados || {}) as { data_referencia?: string; itens?: Item[] };
  const dadosTratado = (tratado.dados || {}) as {
    marcacoes?: Array<{ matricula_vendedor: string; data: string; tipo: string }>;
  };
  const dadosProximo = (proximoResp.dados || {}) as { proximo?: Item | null };
  const itens = Array.isArray(dadosLista.itens) ? dadosLista.itens : [];
  const marcacoes = Array.isArray(dadosTratado.marcacoes) ? dadosTratado.marcacoes : [];
  const proximo = dadosProximo.proximo ?? null;

  return (
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        Controle de TTs
      </h1>
      <nav className="flex shrink-0 gap-1 overflow-x-auto border-b border-border">
        {(
          [
            { valor: "controle" as const, rotulo: "Controle de TT's" },
            { valor: "mes" as const, rotulo: "Mês atual – tratado" },
          ]
        ).map(({ valor, rotulo }) => {
          const href =
            valor === "controle" ? `/t/${slug}/controle-tts` : `/t/${slug}/controle-tts?aba=${valor}`;
          return (
            <Link
              key={valor}
              href={href}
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
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <PainelControleTts
          slug={slug}
          aba={aba}
          dataReferencia={String(dadosLista.data_referencia || "")}
          itens={itens}
          marcacoes={marcacoes}
          proximo={proximo}
          hojeIso={hojeIsoLocal()}
          mesIso={mes}
          diasNoMes={diasNoMesAtual()}
        />
      </div>
    </div>
  );
}

export default function PaginaControleTTs({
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
