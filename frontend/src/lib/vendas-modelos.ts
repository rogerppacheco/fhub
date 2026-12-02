/** Tipos das vendas da empresa (listagem e criação MVP). */

export type VendaResumo = {
  id: number;
  cliente_nome_razao_social: string;
  cliente_cpf_cnpj: string;
  cliente_email?: string | null;
  telefone1?: string;
  telefone2?: string;
  plano_nome?: string | null;
  forma_pagamento_nome?: string | null;
  status_tratamento_nome?: string | null;
  status_esteira_nome?: string | null;
  vendedor_nome?: string | null;
  ordem_servico?: string | null;
  data_criacao: string;
  forma_entrada?: string | null;
  observacoes?: string | null;
  nome_mae?: string | null;
  data_nascimento?: string | null;
  cep?: string | null;
  logradouro?: string | null;
  numero_residencia?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  /** Presente no detalhe (serializer aninhado). */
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
  /** Id da venda criada, para redirecionar. */
  id?: number;
};

export const VENDA_INICIAL: EstadoDaVenda = {};

export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

const DATA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatarDataHora(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? valor : DATA.format(data);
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
