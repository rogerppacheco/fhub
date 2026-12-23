import { Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { BotaoAtualizarTts, PainelControleTts } from "@/components/controle-tts/painel-controle-tts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chamarApi } from "@/lib/api";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { diasNoMesSP, hojeIsoSP, mesIsoAtualSP } from "@/lib/datas";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Controle de TTs" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "controle" | "mes";

const PAGE_SIZE = 25;

type Item = {
  matricula_vendedor: string;
  ultima_venda?: string | null;
  dias_sem_vender?: number | null;
};

type RespostaTts = {
  data_referencia?: string;
  itens?: Item[];
  total?: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
};

function primeiro(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba: Aba = primeiro(busca.aba) === "mes" ? "mes" : "controle";
  const q = primeiro(busca.q).trim();
  const pageReq = Math.max(1, Number.parseInt(primeiro(busca.page) || "1", 10) || 1);

  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const mes = mesIsoAtualSP();
  const apiQs = new URLSearchParams({
    page: String(pageReq),
    page_size: String(PAGE_SIZE),
  });
  if (q) apiQs.set("q", q);

  const [lista, tratado, proximoResp] = await Promise.all([
    chamarApi<RespostaTts>(`/api/crm/controle-tts/?${apiQs.toString()}`, {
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

  if (!lista.ok || !tratado.ok || !proximoResp.ok) {
    const falha = !lista.ok ? lista : !tratado.ok ? tratado : proximoResp;
    if (falha.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (falha.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const dadosLista = lista.dados || {};
  const dadosTratado = tratado.dados || {};
  const dadosProximo = proximoResp.dados || {};
  const itens = Array.isArray(dadosLista.itens) ? dadosLista.itens : [];
  const marcacoes = Array.isArray(dadosTratado.marcacoes) ? dadosTratado.marcacoes : [];
  const proximo = dadosProximo.proximo ?? null;
  const total = typeof dadosLista.total === "number" ? dadosLista.total : itens.length;
  const pagina = typeof dadosLista.page === "number" ? dadosLista.page : pageReq;
  const totalPaginas =
    typeof dadosLista.total_pages === "number"
      ? dadosLista.total_pages
      : Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className={CASCA_OPERACAO}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-lg font-semibold tracking-tight">Controle de TTs</h1>
          <nav aria-label="Seções Controle de TTs" className="flex shrink-0 gap-1 overflow-x-auto">
            {(
              [
                { valor: "controle" as const, rotulo: "Controle de TT's" },
                { valor: "mes" as const, rotulo: "Mês atual – tratado" },
              ]
            ).map(({ valor, rotulo }) => {
              const sp = new URLSearchParams();
              if (valor === "mes") sp.set("aba", "mes");
              if (q) sp.set("q", q);
              const qs = sp.toString();
              const href = qs ? `/t/${slug}/controle-tts?${qs}` : `/t/${slug}/controle-tts`;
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
        </div>

        <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
          <form
            action={`/t/${slug}/controle-tts`}
            method="get"
            className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial"
          >
            {aba === "mes" ? <input type="hidden" name="aba" value="mes" /> : null}
            <div className="relative min-w-0 flex-1 sm:w-48 sm:flex-initial">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                name="q"
                defaultValue={q}
                placeholder="Buscar TT…"
                aria-label="Filtrar por matrícula TT"
                className="h-control-compact pl-8"
              />
            </div>
            <Button type="submit" tamanho="pequeno" variante="contorno">
              Filtrar
            </Button>
          </form>
          <BotaoAtualizarTts />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <PainelControleTts
          slug={slug}
          aba={aba}
          busca={q}
          dataReferencia={String(dadosLista.data_referencia || "")}
          itens={itens}
          marcacoes={marcacoes}
          proximo={proximo}
          hojeIso={hojeIsoSP()}
          mesIso={mes}
          diasNoMes={diasNoMesSP()}
          paginacao={{ total, pagina, tamanhoPagina: PAGE_SIZE, totalPaginas }}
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
