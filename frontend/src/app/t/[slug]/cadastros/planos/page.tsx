import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeCadastro, CarregandoCadastro } from "@/components/cadastros/avisos";
import { CadastroDePlanos } from "@/components/cadastros/planos";
import { listarOperadoras, listarPlanos } from "@/lib/cadastros";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Planos",
};

type Parametros = PageProps<"/t/[slug]/cadastros/planos">["params"];

async function Planos({ params }: { params: Parametros }) {
  const { slug } = await params;
  const [{ sessao }, planos, operadoras] = await Promise.all([
    exigirEmpresa(slug),
    listarPlanos(slug),
    listarOperadoras(slug),
  ]);
  if (!planos.ok) return <AvisoDeCadastro motivo={planos.motivo} />;

  return (
    <CadastroDePlanos
      slug={slug}
      itens={planos.itens}
      // Quem só consulta os planos pode não ter acesso às operadoras; a lista
      // serve apenas ao formulário de quem edita.
      operadoras={operadoras.ok ? operadoras.itens : []}
      podeAlterar={sessao.usuario.administra_empresa}
    />
  );
}

export default function PaginaDePlanos({ params }: PageProps<"/t/[slug]/cadastros/planos">) {
  return (
    <Suspense fallback={<CarregandoCadastro />}>
      <Planos params={params} />
    </Suspense>
  );
}
