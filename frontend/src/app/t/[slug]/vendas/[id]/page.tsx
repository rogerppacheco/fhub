import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { DetalheDaVenda } from "@/components/vendas/detalhe-da-venda";
import { exigirEmpresa } from "@/lib/sessao";
import { obterVenda } from "@/lib/vendas";

export const metadata: Metadata = {
  title: "Venda",
};

type Parametros = PageProps<"/t/[slug]/vendas/[id]">["params"];

async function Conteudo({ params }: { params: Parametros }) {
  const { slug, id } = await params;
  const numero = Number(id);
  if (!Number.isInteger(numero) || numero < 1) {
    return <AvisoDeListagem motivo="indisponivel" />;
  }

  const [, detalhe] = await Promise.all([exigirEmpresa(slug), obterVenda(slug, numero)]);
  if (!detalhe.ok) return <AvisoDeListagem motivo={detalhe.motivo} />;

  return <DetalheDaVenda slug={slug} venda={detalhe.item} />;
}

export default function PaginaDaVenda({ params }: PageProps<"/t/[slug]/vendas/[id]">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
