import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelVendaEsteira } from "@/components/esteira/painel-venda-esteira";
import { listarMotivosPendencia, listarStatus } from "@/lib/cadastros";
import { obterVendaEsteira } from "@/lib/esteira";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Esteira — venda",
};

type Parametros = PageProps<"/t/[slug]/esteira/[vendaId]">["params"];

async function Conteudo({ params }: { params: Parametros }) {
  const { slug, vendaId: bruto } = await params;
  const vendaId = Number(bruto);
  if (!Number.isFinite(vendaId) || vendaId <= 0) notFound();

  await exigirEmpresa(slug);

  const [venda, status, motivos] = await Promise.all([
    obterVendaEsteira(slug, vendaId),
    listarStatus(slug),
    listarMotivosPendencia(slug),
  ]);

  if (!venda.ok) return <AvisoDeListagem motivo={venda.motivo} />;

  const statusEsteira = status.ok
    ? status.itens.filter((s) => (s.tipo || "").toLowerCase() === "esteira")
    : [];
  const motivosOk = motivos.ok ? motivos.itens : [];

  return (
    <PainelVendaEsteira
      slug={slug}
      venda={venda.dados}
      statusOpcoes={statusEsteira.map((s) => ({ id: s.id, nome: s.nome }))}
      motivosOpcoes={motivosOk.map((m) => ({ id: m.id, nome: m.nome }))}
    />
  );
}

export default function PaginaVendaEsteira({
  params,
}: PageProps<"/t/[slug]/esteira/[vendaId]">) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} />
    </Suspense>
  );
}
