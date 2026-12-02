import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { DetalheDoCliente } from "@/components/clientes/detalhe-do-cliente";
import { obterCliente } from "@/lib/clientes";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Cliente",
};

type Parametros = PageProps<"/t/[slug]/clientes/[id]">["params"];

async function Conteudo({ params }: { params: Parametros }) {
  const { slug, id } = await params;
  const numero = Number(id);
  if (!Number.isInteger(numero) || numero < 1) {
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const [, detalhe] = await Promise.all([exigirEmpresa(slug), obterCliente(slug, numero)]);
  if (!detalhe.ok) return <AvisoDeListagem motivo={detalhe.motivo} />;

  return <DetalheDoCliente slug={slug} cliente={detalhe.item} />;
}

export default function PaginaDoCliente({ params }: PageProps<"/t/[slug]/clientes/[id]">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
