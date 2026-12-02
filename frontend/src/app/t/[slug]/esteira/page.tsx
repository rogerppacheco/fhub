import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { ListaFilaEsteira } from "@/components/esteira/lista-fila-esteira";
import { NavegacaoAbasEsteira } from "@/components/esteira/navegacao-abas";
import { listarFilaEsteira, obterContadoresEsteira } from "@/lib/esteira";
import { abaValida } from "@/lib/esteira-modelos";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Esteira",
};

type Parametros = PageProps<"/t/[slug]/esteira">["params"];
type Busca = PageProps<"/t/[slug]/esteira">["searchParams"];

function textoBusca(valor: string | string[] | undefined) {
  return Array.isArray(valor) ? (valor[0] ?? "") : (valor ?? "");
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaValida(busca.aba);
  const status = textoBusca(busca.status);

  await exigirEmpresa(slug);

  const [contadores, fila] = await Promise.all([
    obterContadoresEsteira(slug),
    listarFilaEsteira(slug, {
      statusEsteiraId: status || undefined,
      statusFiltro: aba === "todos" ? undefined : aba,
    }),
  ]);

  if (!fila.ok) return <AvisoDeListagem motivo={fila.motivo} />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Esteira</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Pedidos em aberto desta empresa: pendências, agendamentos e acompanhamento operacional.
        </p>
      </div>
      <NavegacaoAbasEsteira
        slug={slug}
        aba={aba}
        contagens={
          contadores.ok
            ? {
                todos: contadores.dados.todos,
                pendentes: contadores.dados.pendentes,
                agendados: contadores.dados.agendados,
              }
            : undefined
        }
      />
      <ListaFilaEsteira
        slug={slug}
        aba={aba}
        itens={fila.dados.results}
        statusTodos={contadores.ok ? contadores.dados.status_todos : []}
        statusAtual={status}
        total={fila.dados.count}
      />
    </div>
  );
}

export default function PaginaEsteira({
  params,
  searchParams,
}: PageProps<"/t/[slug]/esteira">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}
