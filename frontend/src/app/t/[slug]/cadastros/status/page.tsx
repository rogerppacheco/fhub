import type { Metadata } from "next";
import { Suspense } from "react";

import { AvisoDeCadastro, CarregandoCadastro } from "@/components/cadastros/avisos";
import { CadastroDeStatus } from "@/components/cadastros/status";
import { listarStatus } from "@/lib/cadastros";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Status",
};

type Parametros = PageProps<"/t/[slug]/cadastros/status">["params"];

async function Status({ params }: { params: Parametros }) {
  const { slug } = await params;
  const [{ sessao }, lista] = await Promise.all([exigirEmpresa(slug), listarStatus(slug)]);
  if (!lista.ok) return <AvisoDeCadastro motivo={lista.motivo} />;

  return (
    <CadastroDeStatus
      slug={slug}
      itens={lista.itens}
      podeAlterar={sessao.usuario.administra_empresa}
    />
  );
}

export default function PaginaDeStatus({ params }: PageProps<"/t/[slug]/cadastros/status">) {
  return (
    <Suspense fallback={<CarregandoCadastro />}>
      <Status params={params} />
    </Suspense>
  );
}
