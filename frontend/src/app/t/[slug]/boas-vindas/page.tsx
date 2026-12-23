import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { AcoesFilaBoasVindas, PainelBoasVindas } from "@/components/boas-vindas/painel";
import { chamarApi } from "@/lib/api";
import { CASCA_OPERACAO, CLASSE_ABA_OPERACAO } from "@/lib/classes-operacao";
import { hojeIsoSP } from "@/lib/datas";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO } from "@/lib/tokens";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Boas Vindas" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;
type Aba = "instalacoes" | "retornos";

const PAGE_SIZE = 25;

type RespostaListaBoasVindas = {
  items?: Array<Record<string, unknown>>;
  results?: Array<Record<string, unknown>>;
  total?: number;
  pendentes?: number;
  enviados?: number;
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
  await exigirEmpresa(slug);

  const aba: Aba = primeiro(busca.aba) === "retornos" ? "retornos" : "instalacoes";
  const data = primeiro(busca.data).trim() || hojeIsoSP();
  const q = primeiro(busca.q).trim();
  const pageReq = Math.max(1, Number.parseInt(primeiro(busca.page) || "1", 10) || 1);

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const apiQs = new URLSearchParams({
    page: String(pageReq),
    page_size: String(PAGE_SIZE),
  });
  if (aba === "instalacoes") apiQs.set("data", data);
  if (q) apiQs.set("q", q);

  const caminho =
    aba === "retornos"
      ? `/api/crm/boas-vindas/retornos/?${apiQs.toString()}`
      : `/api/crm/boas-vindas/instalacoes/?${apiQs.toString()}`;

  const [listaRes, statusRes, filaRes] = await Promise.all([
    chamarApi<RespostaListaBoasVindas | Array<Record<string, unknown>>>(caminho, {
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
      : Promise.resolve({ ok: true as const, dados: {} as Record<string, unknown> }),
  ]);

  if (!listaRes.ok) {
    if (listaRes.status === 402) return <AvisoDeListagem motivo="assinatura" />;
    if (listaRes.status === 403) return <AvisoDeListagem motivo="sem_permissao" />;
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const dadosLista = listaRes.dados;
  const itens = Array.isArray(dadosLista)
    ? dadosLista
    : ((dadosLista.items ?? dadosLista.results ?? []) as Array<Record<string, unknown>>);
  const total =
    !Array.isArray(dadosLista) && typeof dadosLista.total === "number"
      ? dadosLista.total
      : itens.length;
  const pagina =
    !Array.isArray(dadosLista) && typeof dadosLista.page === "number" ? dadosLista.page : pageReq;
  const totalPaginas =
    !Array.isArray(dadosLista) && typeof dadosLista.total_pages === "number"
      ? dadosLista.total_pages
      : Math.max(1, Math.ceil(total / PAGE_SIZE));

  const statusOpcoes = statusRes.ok
    ? ((statusRes.dados.items || []) as Array<{ codigo: string; nome: string }>)
    : [];
  const filaStatus = filaRes.ok ? (filaRes.dados as Record<string, unknown>) : null;
  const resumoInstalacoes = !Array.isArray(dadosLista)
    ? {
        total: typeof dadosLista.total === "number" ? dadosLista.total : total,
        pendentes: typeof dadosLista.pendentes === "number" ? dadosLista.pendentes : undefined,
        enviados: typeof dadosLista.enviados === "number" ? dadosLista.enviados : undefined,
      }
    : null;

  return (
    <div className={CASCA_OPERACAO}>
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border pb-1.5">
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1">
          <h1 className="text-lg font-semibold tracking-tight">Boas-vindas</h1>
          <nav aria-label="Seções Boas-vindas" className="flex shrink-0 gap-1">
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
        </div>

        {aba === "instalacoes" ? <AcoesFilaBoasVindas slug={slug} data={data} /> : null}
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <PainelBoasVindas
          slug={slug}
          aba={aba}
          data={data}
          busca={q}
          itens={itens}
          statusOpcoes={statusOpcoes}
          filaStatus={filaStatus}
          resumoInstalacoes={resumoInstalacoes}
          paginacao={{ total, pagina, tamanhoPagina: PAGE_SIZE, totalPaginas }}
        />
      </div>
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
