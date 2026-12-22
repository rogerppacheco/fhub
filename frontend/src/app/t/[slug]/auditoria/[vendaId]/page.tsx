import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelVendaAuditoria } from "@/components/auditoria/painel-venda-auditoria";
import {
  listarFilaAuditoria,
  listarLigacoesDaVenda,
  obterVendaAuditoria,
} from "@/lib/auditoria";
import { listarFormasDePagamento, listarPlanos, listarStatus } from "@/lib/cadastros";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Auditar venda",
};

type Parametros = PageProps<"/t/[slug]/auditoria/[vendaId]">["params"];

async function Conteudo({ params }: { params: Parametros }) {
  const { slug, vendaId: bruto } = await params;
  const vendaId = Number(bruto);
  if (!Number.isFinite(vendaId) || vendaId <= 0) notFound();

  const [{ sessao }, venda, ligacoes, statusLista, planosLista, formasLista, filaLista] =
    await Promise.all([
      exigirEmpresa(slug),
      obterVendaAuditoria(slug, vendaId),
      listarLigacoesDaVenda(slug, vendaId),
      listarStatus(slug),
      listarPlanos(slug),
      listarFormasDePagamento(slug),
      listarFilaAuditoria(slug, { page: 1 }),
    ]);

  if (!venda.ok) return <AvisoDeListagem motivo={venda.motivo} />;

  const statusTratamento = statusLista.ok
    ? statusLista.itens.filter((s) => (s.tipo || "").toUpperCase().includes("TRAT"))
    : [];
  const planos = planosLista.ok ? planosLista.itens.filter((p) => p.ativo !== false) : [];
  const formasPagamento = formasLista.ok ? formasLista.itens.filter((f) => f.ativo !== false) : [];
  const proximoVendaId = filaLista.ok
    ? (filaLista.dados.results.find((item) => item.id !== vendaId)?.id ?? null)
    : null;

  const auditorLogadoNome =
    (sessao.usuario.nome || sessao.usuario.username || "Auditor").trim().split(/\s+/)[0] ||
    "Auditor";

  return (
    <PainelVendaAuditoria
      key={venda.dados.id}
      slug={slug}
      venda={venda.dados}
      ligacoes={ligacoes.ok ? ligacoes.dados : []}
      auditorLogadoNome={auditorLogadoNome}
      auditorLogadoId={sessao.usuario.id}
      statusTratamento={statusTratamento}
      planos={planos}
      formasPagamento={formasPagamento}
      proximoVendaId={proximoVendaId}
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
