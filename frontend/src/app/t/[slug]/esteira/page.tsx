import type { Metadata } from "next";
import { Suspense, type ReactNode } from "react";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { PainelEsteira } from "@/components/esteira/painel-esteira";
import { listarMotivosPendencia, listarStatus } from "@/lib/cadastros";
import {
  listarVendasEsteira,
  obterChurnTratamento,
  obterConfigEsteira,
  obterContadoresEsteira,
  obterGestaoAproveitamento,
  obterRelatorioTempoEsteira,
} from "@/lib/esteira";
import {
  abaEsteiraValida,
  flowDaAba,
  statusFiltroDaAba,
  type AbaEsteira,
  type VendaEsteira,
} from "@/lib/esteira-modelos";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Esteira",
};

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

function texto(valor: string | string[] | undefined) {
  return Array.isArray(valor) ? (valor[0] ?? "") : (valor ?? "");
}

function numero(valor: string | string[] | undefined, padrao: number) {
  const n = Number(texto(valor));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : padrao;
}

async function Conteudo({
  params,
  searchParams,
}: {
  params: Parametros;
  searchParams: Busca;
}): Promise<ReactNode> {
  const { slug } = await params;
  const busca = await searchParams;
  const aba = abaEsteiraValida(busca.aba);
  const search = texto(busca.search);
  const turno = texto(busca.turno);
  const tipoPendencia = texto(busca.tipo_pendencia);
  const dataDia = texto(busca.data_dia);
  const page = numero(busca.page, 1);
  const pageSize = numero(busca.page_size, 50);

  const { empresa } = await exigirEmpresa(slug);
  const podeGestao = Boolean(empresa.acesso_liberado);

  const abasGestao: AbaEsteira[] = [
    "VENDAS_TOTAIS",
    "GESTAO_APROVEITAMENTO",
    "CHURN_TRATAMENTO",
  ];
  const abaEfetiva: AbaEsteira =
    abasGestao.includes(aba) && !podeGestao ? "TODOS" : aba;

  const [statusRes, motivosRes, contadoresRes, configRes] = await Promise.all([
    listarStatus(slug),
    listarMotivosPendencia(slug),
    obterContadoresEsteira(slug),
    obterConfigEsteira(slug),
  ]);

  const statusLista = statusRes.ok
    ? statusRes.itens
        .filter((s) => (s.tipo || "").toLowerCase() === "esteira")
        .map((s) => ({ id: s.id, nome: s.nome }))
    : [];
  const motivos = motivosRes.ok
    ? motivosRes.itens.map((m) => ({
        id: m.id,
        nome: m.nome,
        tipo_pendencia: m.tipo_pendencia ?? undefined,
      }))
    : [];

  let itens: VendaEsteira[] = [];
  let total = 0;
  let gestaoDados: Record<string, unknown> | null = null;
  let churnDados: Record<string, unknown> | null = null;
  let tempoDados: Record<string, unknown> | null = null;

  if (abaEfetiva === "GESTAO_APROVEITAMENTO") {
    const gestao = await obterGestaoAproveitamento(slug);
    if (!gestao.ok) return <AvisoDeListagem motivo={gestao.motivo} />;
    gestaoDados = gestao.item;
  } else if (abaEfetiva === "CHURN_TRATAMENTO") {
    const churn = await obterChurnTratamento(slug);
    if (!churn.ok) return <AvisoDeListagem motivo={churn.motivo} />;
    churnDados = churn.item;
  } else if (abaEfetiva === "TEMPO_TRATAMENTO") {
    const tempo = await obterRelatorioTempoEsteira(slug, dataDia || undefined);
    if (!tempo.ok) return <AvisoDeListagem motivo={tempo.motivo} />;
    tempoDados = tempo.item;
  } else {
    const lista = await listarVendasEsteira(slug, {
      flow: flowDaAba(abaEfetiva),
      status: statusFiltroDaAba(abaEfetiva),
      search: search || undefined,
      periodoAgendamento: turno || undefined,
      tipoPendencia: tipoPendencia || undefined,
      dataAgendamentoDia: dataDia || undefined,
      page,
      pageSize,
    });
    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    itens = lista.itens;
    total = lista.total ?? lista.itens.length;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Esteira</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">
          Operação de agendamentos, pendências, instalação, Nio/PAP e gestão — paridade CRM legado.
        </p>
      </div>
      <PainelEsteira
        slug={slug}
        abaAtual={abaEfetiva}
        itens={itens}
        total={total}
        page={page}
        pageSize={pageSize}
        buscaAtual={search}
        turnoAtual={turno}
        tipoPendenciaAtual={tipoPendencia}
        dataDiaAtual={dataDia}
        statusLista={statusLista}
        motivos={motivos}
        contadores={contadoresRes.ok ? contadoresRes.item : null}
        podeGestao={podeGestao}
        config={configRes.ok ? configRes.item : null}
        gestaoDados={gestaoDados}
        churnDados={churnDados}
        tempoDados={tempoDados}
      />
    </div>
  );
}

export default function PaginaEsteira({
  params,
  searchParams,
}: {
  params: Parametros;
  searchParams: Busca;
}) {
  return (
    <Suspense fallback={<CarregandoListagem />}>
      <Conteudo params={params} searchParams={searchParams} />
    </Suspense>
  );
}
