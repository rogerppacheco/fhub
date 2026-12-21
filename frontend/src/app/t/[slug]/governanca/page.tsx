import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { AvisoDeListagem, CarregandoListagem } from "@/components/aviso-de-listagem";
import { SeletorSecaoGovernanca } from "@/components/governanca/seletor-secao";
import { CASCA_OPERACAO } from "@/lib/classes-operacao";
import {
  PainelGovernanca,
  type DadosGovernanca,
} from "@/components/governanca/painel-governanca";
import { chamarApi } from "@/lib/api";
import {
  listarEtapasErroAjudaGc,
  listarFormasDePagamento,
  listarMotivosPendencia,
  listarOperadoras,
  listarPlanos,
  listarStatus,
  listarStatusAgendamento,
} from "@/lib/cadastros";
import { listarGovernanca, listaDe, obterGovernanca } from "@/lib/governanca-lista";
import { exigirEmpresa } from "@/lib/sessao";
import { COOKIE_ACESSO, urlDaApi } from "@/lib/tokens";
import { listarUsuarios } from "@/lib/usuarios";
import type { OpcaoSimples, UsuarioDaEmpresa } from "@/lib/usuarios-modelos";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Governança" };

type Parametros = Promise<{ slug: string }>;
type Busca = Promise<Record<string, string | string[] | undefined>>;

const SECOES = [
  { grupo: "Administração", itens: [
    { valor: "usuarios", rotulo: "Gestão de Usuários" },
    { valor: "perfis", rotulo: "Perfis de Acesso" },
    { valor: "permissoes_sistema", rotulo: "Todas as Permissões" },
  ]},
  { grupo: "Configurações CRM", itens: [
    { valor: "comissionamento", rotulo: "Comissionamento" },
    { valor: "cadastros_gerais", rotulo: "Cadastros Gerais" },
    { valor: "motivos", rotulo: "Motivos de Ausência" },
    { valor: "feriados", rotulo: "Feriados / Sazonalidade" },
  ]},
  { grupo: "Automação", itens: [
    { valor: "automacao", rotulo: "Automação WhatsApp" },
    { valor: "robos-pap", rotulo: "Contas de Serviço (Robôs)" },
    { valor: "pap-logins", rotulo: "Logins PAP" },
  ]},
  { grupo: "Financeiro", itens: [
    { valor: "relatorios", rotulo: "Relatórios" },
  ]},
] as const;

const SECOES_VALIDAS = new Set(
  SECOES.flatMap((g) => g.itens.map((i) => i.valor)),
);

function param(busca: Record<string, string | string[] | undefined>, nome: string) {
  const v = busca[nome];
  return Array.isArray(v) ? v[0] ?? "" : v ?? "";
}

function vazio(): DadosGovernanca {
  return {
    slug: "",
    secao: "robos-pap",
    aba: "",
    podeAlterar: false,
    contas: [],
    motivos: [],
    feriados: [],
    diasFiscais: [],
    isencao: null,
    urlCalendario: null,
    usuarios: [],
    perfisCrm: [],
    supervisores: [],
    gruposAcesso: [],
    grupos: [],
    permissoes: [],
    faixas: [],
    matriz: null,
    configsVendedor: [],
    cidades: [],
    comissoesOperadora: [],
    campanhas: [],
    lancamentos: [],
    planosComissao: [],
    usuariosComissao: [],
    mesRefComissao: "",
    operadoras: [],
    planos: [],
    formas: [],
    status: [],
    statusAgendamento: [],
    motivosPendencia: [],
    etapasErro: [],
    regrasAutomacao: [],
    gruposDisparo: [],
    historicoPap: [],
    iaConfig: null,
    telefonesSemIa: [],
    relatorioFinanceiro: null,
    resultadoCampanha: null,
    dataInicio: "",
    dataFim: "",
    campanhaId: "",
  };
}

function opcoesDeUsuarios(itens: UsuarioDaEmpresa[]): OpcaoSimples[] {
  return itens.map((u) => ({
    id: u.id,
    nome: u.nome_completo?.trim() || `${u.first_name} ${u.last_name}`.trim() || u.username,
  }));
}

async function Conteudo({ params, searchParams }: { params: Parametros; searchParams: Busca }) {
  const { slug } = await params;
  const busca = await searchParams;
  const secaoRaw = param(busca, "secao");
  const secao = SECOES_VALIDAS.has(secaoRaw as never) ? secaoRaw : "usuarios";
  const aba = param(busca, "aba");
  const { sessao } = await exigirEmpresa(slug);
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const base = vazio();
  base.slug = slug;
  base.secao = secao;
  base.aba = aba;
  base.podeAlterar = sessao.usuario.administra_empresa;
  try {
    base.urlCalendario = `${urlDaApi()}/calendario/?modo=iframe`;
  } catch {
    base.urlCalendario = null;
  }

  const falha = (motivo: "assinatura" | "sem_permissao" | "indisponivel") => (
    <AvisoDeListagem motivo={motivo} />
  );

  if (secao === "robos-pap") {
    const pap = await chamarApi("/api/contas-servico-pap/", { token, empresa: slug });
    if (!pap.ok) {
      if (pap.status === 402) return falha("assinatura");
      if (pap.status === 403) return falha("sem_permissao");
      return falha("indisponivel");
    }
    base.contas = listaDe(pap.dados);
  } else if (secao === "motivos") {
    const r = await chamarApi("/api/presenca/motivos/", { token, empresa: slug });
    if (!r.ok) {
      if (r.status === 402) return falha("assinatura");
      if (r.status === 403) return falha("sem_permissao");
      return falha("indisponivel");
    }
    base.motivos = listaDe(r.dados);
  } else if (secao === "feriados") {
    const agora = new Date();
    const ano = agora.getFullYear();
    const mes = agora.getMonth() + 1;
    const [r, fiscais] = await Promise.all([
      chamarApi("/api/presenca/dias-nao-uteis/", { token, empresa: slug }),
      chamarApi(`/api/dias-fiscais/?ano=${ano}&mes=${mes}`, { token, empresa: slug }),
    ]);
    if (!r.ok) {
      if (r.status === 402) return falha("assinatura");
      if (r.status === 403) return falha("sem_permissao");
      return falha("indisponivel");
    }
    base.feriados = listaDe(r.dados);
    if (fiscais.ok) base.diasFiscais = listaDe(fiscais.dados);
  } else if (secao === "usuarios") {
    const [lista, perfis, grupos] = await Promise.all([
      listarUsuarios(slug),
      listarGovernanca<{ id: number; nome: string }>(slug, "/api/perfis/"),
      listarGovernanca<{ id: number; name: string }>(slug, "/api/grupos/"),
    ]);
    if (!lista.ok) return falha(lista.motivo);
    base.usuarios = lista.itens;
    base.supervisores = opcoesDeUsuarios(lista.itens);
    if (perfis.ok) {
      base.perfisCrm = perfis.itens.map((p) => ({ id: p.id, nome: p.nome }));
    }
    if (grupos.ok) {
      base.gruposAcesso = grupos.itens.map((g) => ({ id: g.id, nome: g.name }));
    }
  } else if (secao === "perfis" || secao === "permissoes_sistema") {
    const [grupos, perms] = await Promise.all([
      listarGovernanca(slug, "/api/grupos/"),
      listarGovernanca<{ id: number; name: string; codename: string }>(slug, "/api/permissoes/"),
    ]);
    if (!perms.ok) return falha(perms.motivo);
    base.permissoes = perms.itens;
    if (grupos.ok) {
      base.grupos = grupos.itens as DadosGovernanca["grupos"];
    }
  } else if (secao === "comissionamento") {
    const agora = new Date();
    const ref = param(busca, "ref");
    const mesRef = /^\d{4}-\d{2}$/.test(ref)
      ? ref
      : `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, "0")}`;
    const [ano, mes] = mesRef.split("-").map(Number);
    base.mesRefComissao = mesRef;
    const [
      faixas,
      matriz,
      configs,
      cidades,
      comissoes,
      campanhas,
      lancamentos,
      planos,
      usuarios,
      isencao,
      formas,
    ] = await Promise.all([
      listarGovernanca(slug, "/api/crm/regras-comissao-faixa/"),
      obterGovernanca<Record<string, unknown>>(slug, "/api/crm/comissao-matriz/"),
      listarGovernanca(slug, `/api/crm/config-comissao-vendedor/?ano=${ano}&mes=${mes}`),
      listarGovernanca(slug, "/api/crm/cidades-oferta-especial/"),
      listarGovernanca(slug, "/api/crm/comissoes-operadora/"),
      listarGovernanca(slug, "/api/crm/campanhas/"),
      listarGovernanca(slug, "/api/crm/lancamentos-financeiros/"),
      listarGovernanca(slug, "/api/crm/planos/?incluir_inativos=1"),
      listarGovernanca(slug, "/api/usuarios/?page_size=500"),
      obterGovernanca<Record<string, unknown>>(slug, "/api/crm/config-isencao-boleto-volume/"),
      listarFormasDePagamento(slug),
    ]);
    if (faixas.ok) base.faixas = faixas.itens;
    if (matriz.ok) base.matriz = matriz.dados;
    if (configs.ok) base.configsVendedor = configs.itens;
    if (cidades.ok) base.cidades = cidades.itens;
    if (comissoes.ok) base.comissoesOperadora = comissoes.itens;
    if (campanhas.ok) base.campanhas = campanhas.itens;
    if (lancamentos.ok) base.lancamentos = lancamentos.itens;
    if (planos.ok) base.planosComissao = planos.itens;
    if (usuarios.ok) base.usuariosComissao = usuarios.itens;
    if (isencao.ok) base.isencao = isencao.dados;
    if (formas.ok) base.formas = formas.itens;
  } else if (secao === "cadastros_gerais") {
    const [
      operadoras,
      planos,
      formas,
      status,
      statusAg,
      motivosP,
      etapas,
    ] = await Promise.all([
      listarOperadoras(slug),
      listarPlanos(slug),
      listarFormasDePagamento(slug),
      listarStatus(slug),
      listarStatusAgendamento(slug),
      listarMotivosPendencia(slug),
      listarEtapasErroAjudaGc(slug),
    ]);
    for (const r of [operadoras, planos, formas, status, statusAg, motivosP, etapas]) {
      if (!r.ok) return falha(r.motivo);
    }
    if (operadoras.ok) base.operadoras = operadoras.itens;
    if (planos.ok) base.planos = planos.itens;
    if (formas.ok) base.formas = formas.itens;
    if (status.ok) base.status = status.itens;
    if (statusAg.ok) base.statusAgendamento = statusAg.itens;
    if (motivosP.ok) base.motivosPendencia = motivosP.itens;
    if (etapas.ok) base.etapasErro = etapas.itens;
  } else if (secao === "automacao") {
    const [regras, grupos] = await Promise.all([
      listarGovernanca(slug, "/api/regras-automacao/"),
      listarGovernanca(slug, "/api/crm/grupos-disparo/"),
    ]);
    if (!regras.ok) return falha(regras.motivo);
    base.regrasAutomacao = regras.itens;
    if (grupos.ok) base.gruposDisparo = grupos.itens;
    else {
      const alt = await listarGovernanca(slug, "/api/crm/grupos-disparo-api/");
      if (alt.ok) base.gruposDisparo = alt.itens;
    }
  } else if (secao === "pap-logins") {
    const [hist, ia, tels] = await Promise.all([
      obterGovernanca<{ results?: unknown[] }>(slug, "/api/crm/historico-consultas-pap-bo/"),
      obterGovernanca<{ config?: Record<string, unknown>; telefones_sem_ia?: unknown[] }>(
        slug,
        "/api/crm/whatsapp-ia-config/",
      ),
      listarGovernanca(slug, "/api/crm/whatsapp-telefones-sem-ia/"),
    ]);
    if (hist.ok) base.historicoPap = listaDe(hist.dados);
    if (ia.ok) {
      base.iaConfig = ia.dados.config ?? (ia.dados as Record<string, unknown>);
      if (!tels.ok && Array.isArray(ia.dados.telefones_sem_ia)) {
        base.telefonesSemIa = ia.dados.telefones_sem_ia as Array<Record<string, unknown>>;
      }
    }
    if (tels.ok) base.telefonesSemIa = tels.itens;
  } else if (secao === "relatorios") {
    const dataInicio = param(busca, "data_inicio");
    const dataFim = param(busca, "data_fim");
    const campanhaId = param(busca, "campanha_id");
    base.dataInicio = dataInicio;
    base.dataFim = dataFim;
    base.campanhaId = campanhaId;
    const campanhas = await listarGovernanca(slug, "/api/crm/campanhas/");
    if (campanhas.ok) base.campanhas = campanhas.itens;
    if (aba !== "campanhas" && dataInicio && dataFim) {
      const qs = new URLSearchParams({ data_inicio: dataInicio, data_fim: dataFim });
      const fin = await obterGovernanca<Record<string, unknown>>(
        slug,
        `/api/presenca/relatorio-financeiro/?${qs}`,
      );
      if (fin.ok) base.relatorioFinanceiro = fin.dados;
    }
    if (aba === "campanhas" && campanhaId) {
      const res = await obterGovernanca<Record<string, unknown>>(
        slug,
        `/api/crm/campanhas/${campanhaId}/resultado/`,
      );
      if (res.ok) base.resultadoCampanha = res.dados;
    }
  }

  return (
    <div className={`${CASCA_OPERACAO} lg:flex-row lg:gap-4`}>
      <aside className="hidden w-56 shrink-0 flex-col overflow-hidden rounded-lg border border-border bg-card lg:flex">
        <div className="shrink-0 border-b border-border px-3 py-2.5">
          <h1 className="text-lg font-semibold tracking-tight">Configurações</h1>
        </div>
        <nav aria-label="Seções de configurações" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-2">
          {SECOES.map((grupo) => (
            <div key={grupo.grupo} className="space-y-0.5">
              <p className="px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                {grupo.grupo}
              </p>
              {grupo.itens.map((s) => (
                <Link
                  key={s.valor}
                  href={`/t/${slug}/governanca?secao=${s.valor}`}
                  aria-current={secao === s.valor ? "page" : undefined}
                  className={cn(
                    "flex h-control-compact items-center rounded-md px-2.5 text-sm",
                    secao === s.valor
                      ? "bg-accent font-medium text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                  )}
                >
                  {s.rotulo}
                </Link>
              ))}
            </div>
          ))}
          <div className="space-y-0.5 border-t border-border pt-3">
            <p className="px-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Acesso rápido
            </p>
            <Link
              href={`/t/${slug}/performance`}
              className="flex h-control-compact items-center rounded-md px-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Painel de Performance
            </Link>
            <Link
              href={`/t/${slug}/presenca`}
              className="flex h-control-compact items-center rounded-md px-2.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              Presença
            </Link>
          </div>
        </nav>
      </aside>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 overflow-hidden">
        <div className="flex shrink-0 flex-col gap-2 lg:hidden">
          <h1 className="text-lg font-semibold tracking-tight">Configurações</h1>
          <SeletorSecaoGovernanca slug={slug} secao={secao} secoes={SECOES} />
        </div>
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-auto">
          <PainelGovernanca {...base} />
        </div>
      </div>
    </div>
  );
}

export default function PaginaGovernanca({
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
