import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeCadastro, CarregandoCadastro } from "@/components/cadastros/avisos";
import { CadastroDeOperadoras } from "@/components/cadastros/operadoras";
import { listarOperadoras } from "@/lib/cadastros";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Operadoras",
};

type Parametros = PageProps<"/t/[slug]/cadastros">["params"];

async function Operadoras({ params }: { params: Parametros }) {
  const { slug } = await params;
  const [{ sessao }, lista] = await Promise.all([exigirEmpresa(slug), listarOperadoras(slug)]);
  if (!lista.ok) return <AvisoDeCadastro motivo={lista.motivo} />;

  return (
    <CadastroDeOperadoras
      slug={slug}
      itens={lista.itens}
      podeAlterar={sessao.usuario.administra_empresa}
    />
  );
}

export default function PaginaDeOperadoras({ params }: PageProps<"/t/[slug]/cadastros">) {
  return (
    <Suspense fallback={<CarregandoCadastro />}>
      <Operadoras params={params} />
    </Suspense>
  );
}
