import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { ListaDeClientes } from "@/components/clientes/lista-de-clientes";
import { CASCA_OPERACAO } from "@/components/ui/barra-filtros";
import { listarClientes } from "@/lib/clientes";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Clientes",
};

type Parametros = PageProps<"/t/[slug]/clientes">["params"];

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  const [, lista] = await Promise.all([exigirEmpresa(slug), listarClientes(slug)]);
  if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;

  return (
    <div className={CASCA_OPERACAO}>
      <h1 className="flex h-control-compact shrink-0 items-center text-lg font-semibold tracking-tight">
        Clientes
      </h1>
      <ListaDeClientes slug={slug} itens={lista.itens} />
    </div>
  );
}

export default function PaginaDeClientes({ params }: PageProps<"/t/[slug]/clientes">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
