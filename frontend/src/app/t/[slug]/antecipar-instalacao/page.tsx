import { Download, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { BuscaAntecipar } from "@/components/antecipar/busca-solicitar";
import { FormConfigAntecipar } from "@/components/antecipar/form-config";
import { PainelHistoricoAntecipar } from "@/components/antecipar/painel-historico";
import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { chamarApi } from "@/lib/api";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Antecipar Instalação" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "solicitar" | "config" | "historico";

const PAGE_SIZE = 25;

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: "solicitar", rotulo: "Solicitar" },
  { valor: "config", rotulo: "Configuração" },
  { valor: "historico", rotulo: "Histórico" },
];

type RespostaHistorico = {
  results?: Array<Record<string, unknown>>;
  total?: number;
  page?: number;
  page_size?: number;
  total_pages?: number;
  pode_registrar_resposta_gc?: boolean;
};

function primeiro(v: string | string[] | undefined): string {
  return Array.isArray(v) ? (v[0] ?? "") : (v ?? "");
}

function abaValida(v: unknown): Aba {
  const s = Array.isArray(v) ? v[0] : v;
  if (s === "config" || s === "historico" || s === "solicitar") return s;
  return "solicitar";
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaValida(busca.aba);
  const q = primeiro(busca.q).trim();
  const pageReq = Math.max(1, Number.parseInt(primeiro(busca.page) || "1", 10) || 1);

  await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  let corpo: ReactNode;
  let controlesHeader: ReactNode = null;

  if (aba === "config") {
    const resposta = await chamarApi<Record<string, unknown>>(
      "/api/crm/antecipar-instalacao/config/",
      { token, empresa: slug },
    );
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    corpo = <FormConfigAntecipar slug={slug} config={resposta.dados} />;
  } else if (aba === "historico") {
    const apiQs = new URLSearchParams({
      page: String(pageReq),
      page_size: String(PAGE_SIZE),
    });
    if (q) apiQs.set("q", q);

    const resposta = await chamarApi<RespostaHistorico | Array<Record<string, unknown>>>(
      `/api/crm/antecipar-instalacao/historico/?${apiQs.toString()}`,
      { token, empresa: slug, tempoLimiteMs: 60_000 },
    );
    if (!resposta.ok) {
      if (resposta.status === 402) return <AvisoDeListagem motivo="assinatura" />;
      if (resposta.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
      return <AvisoDeListagem motivo="indisponivel" />;
    }
    const dados = resposta.dados;
    const itens = Array.isArray(dados)
      ? dados
      : ((dados.results ?? []) as Array<Record<string, unknown>>);
    const total =
      !Array.isArray(dados) && typeof dados.total === "number" ? dados.total : itens.length;
    const pagina =
      !Array.isArray(dados) && typeof dados.page === "number" ? dados.page : pageReq;
    const totalPaginas =
      !Array.isArray(dados) && typeof dados.total_pages === "number"
        ? dados.total_pages
        : Math.max(1, Math.ceil(total / PAGE_SIZE));
    const podeRegistrarRespostaGc = !Array.isArray(dados)
      ? Boolean(dados.pode_registrar_resposta_gc)
      : false;

    controlesHeader = (
      <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto">
        <form
          action={`/t/${slug}/antecipar-instalacao`}
          method="get"
          className="flex min-w-0 flex-1 items-center gap-1.5 sm:flex-initial"
        >
          <input type="hidden" name="aba" value="historico" />
          <div className="relative min-w-0 flex-1 sm:w-48 sm:flex-initial">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              name="q"
              defaultValue={q}
              placeholder="OS, cliente…"
              aria-label="Buscar no histórico"
              className="h-control-compact pl-8"
            />
          </div>
          <Button type="submit" tamanho="pequeno" variante="contorno">
            Filtrar
          </Button>
        </form>
        <Button asChild tamanho="pequeno" variante="contorno">
          <Link href={`/t/${slug}/antecipar-instalacao/exportar`}>
            <Download className="size-3.5" aria-hidden="true" />
            Exportar
          </Link>
        </Button>
      </div>
    );

    corpo = (
      <PainelHistoricoAntecipar
        slug={slug}
        itens={itens}
        busca={q}
        podeRegistrarRespostaGc={podeRegistrarRespostaGc}
        paginacao={{ total, pagina, tamanhoPagina: PAGE_SIZE, totalPaginas }}
      />
    );
  } else {
    corpo = <BuscaAntecipar slug={slug} />;
  }

  return (
    <div className={CASCA_OPERACAO}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-lg font-semibold tracking-tight">Antecipar Instalação</h1>
          <nav aria-label="Seções Antecipar Instalação" className="flex shrink-0 gap-1 overflow-x-auto">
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
        {controlesHeader}
      </header>
      <div className="flex min-h-0 flex-1 flex-col overflow-auto">{corpo}</div>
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
