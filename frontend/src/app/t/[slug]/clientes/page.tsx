import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { ListaDeClientes } from "@/components/clientes/lista-de-clientes";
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
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Clientes</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Base de clientes desta empresa. Novos registros entram ao criar uma venda.
        </p>
      </div>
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
