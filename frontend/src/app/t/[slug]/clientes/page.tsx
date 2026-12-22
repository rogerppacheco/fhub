import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { ListaDeClientes } from "@/components/clientes/lista-de-clientes";
import { CASCA_OPERACAO } from "@/lib/classes-operacao";
import { listarClientes } from "@/lib/clientes";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Clientes",
};

type Parametros = PageProps<"/t/[slug]/clientes">["params"];
type Busca = PageProps<"/t/[slug]/clientes">["searchParams"];

function parametroUnico(valor: string | string[] | undefined): string {
  return Array.isArray(valor) ? (valor[0] ?? "") : (valor ?? "");
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const paginaRaw = Number.parseInt(parametroUnico(query.page), 10);
  const pagina = Number.isFinite(paginaRaw) && paginaRaw > 0 ? paginaRaw : 1;
  const pageSizeRaw = Number.parseInt(parametroUnico(query.page_size), 10);
  const tamanhoPagina =
    Number.isFinite(pageSizeRaw) && pageSizeRaw >= 10 && pageSizeRaw <= 200 ? pageSizeRaw : 50;
  const busca = parametroUnico(query.search).trim();

  const [, lista] = await Promise.all([
    exigirEmpresa(slug),
    listarClientes(slug, { pagina, tamanhoPagina, busca }),
  ]);
  if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;

  return (
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        Clientes
      </h1>
      <ListaDeClientes
        slug={slug}
        itens={lista.itens}
        total={lista.total}
        pagina={lista.pagina}
        tamanhoPagina={lista.tamanhoPagina}
        temAnterior={lista.temAnterior}
        temProxima={lista.temProxima}
        buscaAtual={busca}
      />
    </div>
  );
}

export default function PaginaDeClientes({
  params,
  searchParams,
}: PageProps<"/t/[slug]/clientes">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}
