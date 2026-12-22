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
  podeAcessarAbaEsteira,
  statusFiltroDaAba,
  type AbaEsteira,
  type ConfigEsteira,
  type PermissoesAbasEsteira,
  type VendaEsteira,
} from "@/lib/esteira-modelos";
import { exigirEmpresa } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Esteira",
};

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

const PAGE_SIZES_PERMITIDOS = new Set([50, 100, 200]);

function texto(valor: string | string[] | undefined) {
  return Array.isArray(valor) ? (valor[0] ?? "") : (valor ?? "");
}

function numero(valor: string | string[] | undefined, padrao: number) {
  const n = Number(texto(valor));
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : padrao;
}

function resolverPermissoesAbas(usuario: {
  perfil: string | null;
  global: boolean;
  administra_empresa: boolean;
  pode_ver_funil?: boolean;
}): PermissoesAbasEsteira {
  const perfilNorm = (usuario.perfil || "").trim().toLowerCase();
  const ehGestaoBase =
    usuario.global ||
    usuario.administra_empresa ||
    perfilNorm === "diretoria" ||
    perfilNorm === "admin" ||
    perfilNorm === "administrador" ||
    perfilNorm === "backoffice";

  const ehGrupoTratamento =
    ehGestaoBase ||
    perfilNorm === "supervisor" ||
    perfilNorm === "auditoria" ||
    perfilNorm === "qualidade" ||
    perfilNorm === "gerente de contas";

  return {
    vendasTotais: ehGestaoBase,
    gestao: ehGestaoBase,
    churn: ehGestaoBase || Boolean(usuario.pode_ver_funil),
    tempo: ehGrupoTratamento,
  };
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
  const motivoPendencia = texto(busca.motivo_pendencia);
  const dataDia = texto(busca.data_dia);
  const mes = texto(busca.mes);
  const page = numero(busca.page, 1);
  const rawPageSize = numero(busca.page_size, 50);
  const pageSize = PAGE_SIZES_PERMITIDOS.has(rawPageSize) ? rawPageSize : 50;

  const { sessao } = await exigirEmpresa(slug);
  const permissoesAbas = resolverPermissoesAbas(sessao.usuario);
  const abaEfetiva: AbaEsteira = podeAcessarAbaEsteira(aba, permissoesAbas) ? aba : "TODOS";

  let itens: VendaEsteira[] = [];
  let total = 0;
  let statusLista: Array<{ id: number; nome: string }> = [];
  let motivos: Array<{ id: number; nome: string; tipo_pendencia?: string }> = [];
  let config: ConfigEsteira | null = null;
  let contadores = null;
  let gestaoDados: Record<string, unknown> | null = null;
  let churnDados: Record<string, unknown> | null = null;
  let tempoDados: Record<string, unknown> | null = null;

  if (abaEfetiva === "GESTAO_APROVEITAMENTO") {
    const [contadoresRes, gestao] = await Promise.all([
      obterContadoresEsteira(slug),
      obterGestaoAproveitamento(slug, { mes: mes || undefined }),
    ]);
    if (!gestao.ok) return <AvisoDeListagem motivo={gestao.motivo} />;
    contadores = contadoresRes.ok ? contadoresRes.item : null;
    gestaoDados = gestao.item;
  } else if (abaEfetiva === "CHURN_TRATAMENTO") {
    const [contadoresRes, churn] = await Promise.all([
      obterContadoresEsteira(slug),
      obterChurnTratamento(slug, {
        mes_referencia: mes || "",
        busca: search || "",
        page: String(page),
        page_size: String(pageSize),
      }),
    ]);
    if (!churn.ok) return <AvisoDeListagem motivo={churn.motivo} />;
    contadores = contadoresRes.ok ? contadoresRes.item : null;
    churnDados = churn.item;
  } else if (abaEfetiva === "TEMPO_TRATAMENTO") {
    const [contadoresRes, tempo] = await Promise.all([
      obterContadoresEsteira(slug),
      obterRelatorioTempoEsteira(slug, dataDia || undefined),
    ]);
    if (!tempo.ok) return <AvisoDeListagem motivo={tempo.motivo} />;
    contadores = contadoresRes.ok ? contadoresRes.item : null;
    tempoDados = tempo.item;
  } else {
    // 1 única rodada paralela (elimina cascata sequencial de 3 etapas no SSR)
    const [lista, contadoresRes, statusRes, motivosRes, configRes] = await Promise.all([
      listarVendasEsteira(slug, {
        flow: flowDaAba(abaEfetiva),
        status: statusFiltroDaAba(abaEfetiva),
        search: search || undefined,
        periodoAgendamento: turno || undefined,
        tipoPendencia: tipoPendencia || undefined,
        motivoPendencia: motivoPendencia || undefined,
        dataAgendamentoDia: dataDia || undefined,
        page,
        pageSize,
      }),
      obterContadoresEsteira(slug),
      listarStatus(slug),
      listarMotivosPendencia(slug),
      obterConfigEsteira(slug),
    ]);

    if (!lista.ok) return <AvisoDeListagem motivo={lista.motivo} />;
    itens = lista.itens;
    total = lista.total ?? lista.itens.length;
    contadores = contadoresRes.ok ? contadoresRes.item : null;
    config = configRes.ok ? configRes.item : null;
    statusLista = statusRes.ok
      ? statusRes.itens
          .filter((s) => (s.tipo || "").toLowerCase() === "esteira")
          .map((s) => ({ id: s.id, nome: s.nome }))
      : [];
    motivos = motivosRes.ok
      ? motivosRes.itens.map((m) => ({
          id: m.id,
          nome: m.nome,
          tipo_pendencia: m.tipo_pendencia ?? undefined,
        }))
      : [];
  }

  return (
    <div className="flex h-[calc(100dvh-var(--topbar-height)-1.5rem)] flex-col overflow-hidden max-lg:h-[calc(100dvh-var(--topbar-height)-5rem)]">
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
        motivoPendenciaAtual={motivoPendencia}
        dataDiaAtual={dataDia}
        mesAtual={mes}
        statusLista={statusLista}
        motivos={motivos}
        contadores={contadores}
        permissoesAbas={permissoesAbas}
        config={config}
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
