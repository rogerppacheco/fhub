import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeCadastro, CarregandoCadastro } from "@/components/cadastros/avisos";
import { CadastroDeFormasDePagamento } from "@/components/cadastros/formas-de-pagamento";
import { listarFormasDePagamento } from "@/lib/cadastros";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Formas de pagamento",
};

type Parametros = PageProps<"/t/[slug]/cadastros/formas-de-pagamento">["params"];

async function FormasDePagamento({ params }: { params: Parametros }) {
  const { slug } = await params;
  const [{ sessao }, lista] = await Promise.all([
    exigirEmpresa(slug),
    listarFormasDePagamento(slug),
  ]);
  if (!lista.ok) return <AvisoDeCadastro motivo={lista.motivo} />;

  return (
    <CadastroDeFormasDePagamento
      slug={slug}
      itens={lista.itens}
      podeAlterar={sessao.usuario.administra_empresa}
    />
  );
}

export default function PaginaDeFormasDePagamento({
  params,
}: PageProps<"/t/[slug]/cadastros/formas-de-pagamento">) {
  return (
    <Suspense fallback={<CarregandoCadastro />}>
      <FormasDePagamento params={params} />
    </Suspense>
  );
}
