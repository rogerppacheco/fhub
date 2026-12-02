/** Tipos e helpers do módulo Vendas (CRM). */

export type VendaResumo = {
  id: number;
  cliente_nome_razao_social: string;
  cliente_cpf_cnpj: string;
  cliente_email?: string | null;
  telefone1?: string | null;
  telefone2?: string | null;
  plano_nome?: string | null;
  forma_pagamento_nome?: string | null;
  status_tratamento_nome?: string | null;
  status_esteira_nome?: string | null;
  motivo_pendencia_nome?: string | null;
  vendedor_nome?: string | null;
  vendedor?: number | null;
  ordem_servico?: string | null;
  data_criacao: string;
  data_agendamento?: string | null;
  periodo_agendamento?: string | null;
  data_abertura?: string | null;
  forma_entrada?: string | null;
  tem_fixo?: boolean | null;
  gerada_os_automatica?: boolean | null;
  reemissao?: boolean | null;
  observacoes?: string | null;
  nome_mae?: string | null;
  data_nascimento?: string | null;
  cpf_representante_legal?: string | null;
  nome_representante_legal?: string | null;
  cep?: string | null;
  logradouro?: string | null;
  numero_residencia?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  ponto_referencia?: string | null;
  plano?: { id: number; nome: string } | null;
  forma_pagamento?: { id: number; nome: string } | null;
  status_tratamento?: { id: number; nome: string } | null;
  status_esteira?: { id: number; nome: string } | null;
};

export type EstadoDaVenda = {
  ok?: boolean;
  erro?: string;
  erros?: Record<string, string>;
  valores?: Record<string, string>;
  id?: number;
  detalhe?: string;
};

export const VENDA_INICIAL: EstadoDaVenda = {};
export const ACAO_VENDA_INICIAL: EstadoDaVenda = {};

export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

export type AbaVendas = "minhas" | "equipe" | "dashboard";
export type PillEsteira = "" | "PENDENC" | "AGENDADO" | "INSTALADA" | "CANCELAD";

export const ABAS_VENDAS: { valor: AbaVendas; rotulo: string }[] = [
  { valor: "minhas", rotulo: "Minhas Vendas" },
  { valor: "equipe", rotulo: "Visão de Equipe" },
  { valor: "dashboard", rotulo: "Dashboard" },
];

export const PILLS_ESTEIRA: { valor: PillEsteira; rotulo: string }[] = [
  { valor: "", rotulo: "Todos" },
  { valor: "PENDENC", rotulo: "Pendentes" },
  { valor: "AGENDADO", rotulo: "Agendados" },
  { valor: "INSTALADA", rotulo: "Instalados" },
  { valor: "CANCELAD", rotulo: "Cancelados" },
];

export function abaVendasValida(valor: string | string[] | undefined): AbaVendas {
  const v = Array.isArray(valor) ? valor[0] : valor;
  if (v === "equipe" || v === "dashboard" || v === "geral") return v === "geral" ? "equipe" : v;
  return "minhas";
}

export function viewDaAba(aba: AbaVendas): "minhas_vendas" | "geral" {
  return aba === "equipe" ? "geral" : "minhas_vendas";
}

const DATA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

const DATA_CURTA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatarDataHora(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? valor : DATA.format(data);
}

export function formatarData(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor.includes("T") ? valor : `${valor}T12:00:00`);
  return Number.isNaN(data.getTime()) ? valor : DATA_CURTA.format(data);
}

export function nomeDoPlano(venda: VendaResumo) {
  return venda.plano_nome ?? venda.plano?.nome ?? "—";
}

export function nomeDaFormaDePagamento(venda: VendaResumo) {
  return venda.forma_pagamento_nome ?? venda.forma_pagamento?.nome ?? "—";
}

export function nomeDoStatusTratamento(venda: VendaResumo) {
  return venda.status_tratamento_nome ?? venda.status_tratamento?.nome ?? "—";
}

export function nomeDoStatusEsteira(venda: VendaResumo) {
  return venda.status_esteira_nome ?? venda.status_esteira?.nome ?? "—";
}

export function rotuloPeriodo(periodo: string | null | undefined) {
  if (!periodo) return "";
  const p = periodo.toUpperCase();
  if (p === "MANHA" || p === "MANHÃ") return "Manhã";
  if (p === "TARDE") return "Tarde";
  return periodo;
}

export type DashboardResumo = {
  total?: number;
  instaladas?: number;
  comissao?: number | string;
  fat_real?: number | string;
  fat_proj?: number | string;
  por_status?: Array<{ nome: string; qtd: number }>;
  [chave: string]: unknown;
};
