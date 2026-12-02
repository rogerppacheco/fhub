import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelVendaAuditoria } from "@/components/auditoria/painel-venda-auditoria";
import { listarLigacoesDaVenda, obterVendaAuditoria } from "@/lib/auditoria";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Auditar venda",
};

type Parametros = PageProps<"/t/[slug]/auditoria/[vendaId]">["params"];

async function Conteudo({ params }: { params: Parametros }) {
  const { slug, vendaId: bruto } = await params;
  const vendaId = Number(bruto);
  if (!Number.isFinite(vendaId) || vendaId <= 0) notFound();

  await exigirEmpresa(slug);

  const [venda, ligacoes] = await Promise.all([
    obterVendaAuditoria(slug, vendaId),
    listarLigacoesDaVenda(slug, vendaId),
  ]);

  if (!venda.ok) return <AvisoDeListagem motivo={venda.motivo} />;

  return (
    <PainelVendaAuditoria
      slug={slug}
      venda={venda.dados}
      ligacoes={ligacoes.ok ? ligacoes.dados : []}
    />
  );
}

export default function PaginaVendaAuditoria({
  params,
}: PageProps<"/t/[slug]/auditoria/[vendaId]">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
