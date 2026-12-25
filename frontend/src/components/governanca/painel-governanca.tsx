"use client";

import { SecaoAutomacao } from "@/components/governanca/secao-automacao";
import { SecaoCadastrosGerais } from "@/components/governanca/secao-cadastros";
import { SecaoComissionamento } from "@/components/governanca/secao-comissionamento";
import { SecaoFeriados } from "@/components/governanca/secao-feriados";
import { SecaoMotivos } from "@/components/governanca/secao-motivos";
import { SecaoPapLogins } from "@/components/governanca/secao-pap-logins";
import { SecaoPerfis } from "@/components/governanca/secao-perfis";
import { SecaoPermissoesSistema } from "@/components/governanca/secao-permissoes";
import { SecaoRelatorios } from "@/components/governanca/secao-relatorios";
import { SecaoTelefonia } from "@/components/governanca/secao-telefonia";
import { SecaoRobosPap } from "@/components/governanca/secao-robos-pap";
import {
  PainelDeUsuarios,
  type PaginacaoUsuarios,
} from "@/components/usuarios/painel-de-usuarios";
import type {
  EtapaErroAjudaGc,
  FormaDePagamento,
  MotivoPendencia,
  Operadora,
  Plano,
  StatusAgendamento,
  StatusDeVenda,
} from "@/lib/cadastros-modelos";
import type { OpcaoSimples, UsuarioDaEmpresa } from "@/lib/usuarios-modelos";

export type DadosGovernanca = {
  slug: string;
  secao: string;
  aba: string;
  podeAlterar: boolean;
  // robos / motivos / feriados / isencao
  contas: Array<Record<string, unknown>>;
  motivos: Array<Record<string, unknown>>;
  feriados: Array<Record<string, unknown>>;
  diasFiscais: Array<Record<string, unknown>>;
  isencao: Record<string, unknown> | null;
  urlCalendario: string | null;
  // usuarios
  usuarios: UsuarioDaEmpresa[];
  usuariosPaginacao?: PaginacaoUsuarios;
  perfisCrm: OpcaoSimples[];
  supervisores: OpcaoSimples[];
  gruposAcesso: OpcaoSimples[];
  // perfis / permissoes
  grupos: Array<{
    id: number;
    name: string;
    permissions?: number[];
    permissions_details?: Array<{ id: number; name: string; codename: string }>;
  }>;
  permissoes: Array<{ id: number; name: string; codename: string }>;
  // comissionamento
  faixas: Array<Record<string, unknown>>;
  matriz: Record<string, unknown> | null;
  configsVendedor: Array<Record<string, unknown>>;
  cidades: Array<Record<string, unknown>>;
  comissoesOperadora: Array<Record<string, unknown>>;
  campanhas: Array<Record<string, unknown>>;
  lancamentos: Array<Record<string, unknown>>;
  planosComissao: Array<Record<string, unknown>>;
  usuariosComissao: Array<Record<string, unknown>>;
  mesRefComissao: string;
  // cadastros
  operadoras: Operadora[];
  planos: Plano[];
  formas: FormaDePagamento[];
  status: StatusDeVenda[];
  statusAgendamento: StatusAgendamento[];
  motivosPendencia: MotivoPendencia[];
  etapasErro: EtapaErroAjudaGc[];
  // automacao
  regrasAutomacao: Array<Record<string, unknown>>;
  gruposDisparo: Array<Record<string, unknown>>;
  // pap-logins
  historicoPap: Array<Record<string, unknown>>;
  iaConfig: Record<string, unknown> | null;
  telefonesSemIa: Array<Record<string, unknown>>;
  // relatorios
  relatorioFinanceiro: Record<string, unknown> | null;
  resultadoCampanha: Record<string, unknown> | null;
  dataInicio: string;
  dataFim: string;
  campanhaId: string;
};

export function PainelGovernanca(dados: DadosGovernanca) {
  const { slug, secao, aba } = dados;

  if (secao === "usuarios") {
    return (
      <PainelDeUsuarios
        slug={slug}
        itens={dados.usuarios}
        paginacao={dados.usuariosPaginacao}
        podeAlterar={dados.podeAlterar}
        perfis={dados.perfisCrm}
        supervisores={dados.supervisores}
        grupos={dados.gruposAcesso}
      />
    );
  }
  if (secao === "perfis") {
    return <SecaoPerfis slug={slug} grupos={dados.grupos} permissoes={dados.permissoes} />;
  }
  if (secao === "permissoes_sistema") {
    return <SecaoPermissoesSistema permissoes={dados.permissoes} />;
  }
  if (secao === "telefonia") {
    return <SecaoTelefonia slug={slug} />;
  }
  if (secao === "comissionamento") {
    return (
      <SecaoComissionamento
        slug={slug}
        aba={aba}
        faixas={dados.faixas}
        matriz={dados.matriz}
        configsVendedor={dados.configsVendedor}
        cidades={dados.cidades}
        comissoesOperadora={dados.comissoesOperadora}
        campanhas={dados.campanhas}
        lancamentos={dados.lancamentos}
        planos={dados.planosComissao}
        usuarios={dados.usuariosComissao}
        formas={dados.formas as unknown as Array<Record<string, unknown>>}
        mesRef={dados.mesRefComissao}
        isencao={dados.isencao}
      />
    );
  }
  if (secao === "cadastros_gerais") {
    return (
      <SecaoCadastrosGerais
        slug={slug}
        aba={aba}
        podeAlterar={dados.podeAlterar}
        operadoras={dados.operadoras}
        planos={dados.planos}
        formas={dados.formas}
        status={dados.status}
        statusAgendamento={dados.statusAgendamento}
        motivosPendencia={dados.motivosPendencia}
        etapasErro={dados.etapasErro}
      />
    );
  }
  if (secao === "motivos") {
    return <SecaoMotivos slug={slug} itens={dados.motivos} />;
  }
  if (secao === "feriados") {
    return (
      <SecaoFeriados
        slug={slug}
        itens={dados.feriados}
        diasFiscais={dados.diasFiscais}
        aba={aba}
      />
    );
  }
  if (secao === "automacao") {
    return (
      <SecaoAutomacao
        slug={slug}
        regras={dados.regrasAutomacao}
        grupos={dados.gruposDisparo}
      />
    );
  }
  if (secao === "pap-logins") {
    return (
      <SecaoPapLogins
        slug={slug}
        aba={aba}
        historico={dados.historicoPap}
        iaConfig={dados.iaConfig}
        telefones={dados.telefonesSemIa}
      />
    );
  }
  if (secao === "relatorios") {
    return (
      <SecaoRelatorios
        slug={slug}
        aba={aba}
        campanhas={dados.campanhas}
        relatorioFinanceiro={dados.relatorioFinanceiro}
        resultadoCampanha={dados.resultadoCampanha}
        dataInicio={dados.dataInicio}
        dataFim={dados.dataFim}
        campanhaId={dados.campanhaId}
      />
    );
  }
  return <SecaoRobosPap slug={slug} itens={dados.contas} />;
}
