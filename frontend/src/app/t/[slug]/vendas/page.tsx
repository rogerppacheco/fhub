import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { ListaDeVendas } from "@/components/vendas/lista-de-vendas";
import { exigirEmpresa } from "@/lib/sessao";
import { listarVendas } from "@/lib/vendas";

export const metadata: Metadata = {
  title: "Vendas",
};

type Parametros = PageProps<"/t/[slug]/vendas">["params"];

async function Conteudo({ params }: { params: Parametros }) {
  const { slug } = await params;
  const [{ empresa }, lista] = await Promise.all([exigirEmpresa(slug), listarVendas(slug)]);
  if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Vendas</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Cadastro e acompanhamento das vendas desta empresa.
        </p>
      </div>
      <ListaDeVendas slug={slug} itens={lista.itens} podeCriar={empresa.acesso_liberado} />
    </div>
  );
}

export default function PaginaDeVendas({ params }: PageProps<"/t/[slug]/vendas">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
