export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

export type AbaComissao = "folha" | "adiantamentos" | "historico";

export const ABAS_COMISSAO: { valor: AbaComissao; rotulo: string }[] = [
  { valor: "folha", rotulo: "Folha (formato Excel)" },
  { valor: "adiantamentos", rotulo: "Adiantamentos (esteira)" },
  { valor: "historico", rotulo: "Histórico de Pagamentos" },
];

export function abaComissaoValida(valor: unknown): AbaComissao {
  const v = Array.isArray(valor) ? valor[0] : valor;
  if (v === "adiantamentos" || v === "historico" || v === "folha") return v;
  return "folha";
}

export type PlanoFolha = {
  plano_nome?: string;
  plano?: string;
  nome?: string;
  qtd_instalada_a_pagar?: number;
  qtd_antecipada?: number;
  valor_total_antecipado?: number;
  valor_total_complemento_sabado?: number;
  valor_unitario_instalados?: number;
  valor_total_instalados?: number;
  comissao_total?: number;
  [chave: string]: unknown;
};

export type DescontoFolha = {
  motivo?: string;
  valor?: number;
  quantidade?: number;
  tipo_exibicao?: string;
  [chave: string]: unknown;
};

export type ResumoFolhaVendedor = {
  liquido?: number;
  comissao_total_geral?: number;
  total_descontos?: number;
  total_bonus?: number;
  complemento_sabado_total?: number;
  total_qtd_instalada_a_pagar?: number;
  total_qtd_vendas_folha?: number;
  faixa_aplicada?: string;
  faixa_referencia?: string;
  origem_valores?: string;
  por_plano?: PlanoFolha[];
  detalhes_descontos?: DescontoFolha[];
  desconta_boleto_pap?: boolean;
  isencao_boleto_por_volume?: boolean;
  isencao_boleto_min_vendas?: number;
  alertas_folha?: Array<{ venda_id?: number; os?: string; nome?: string; situacao?: string }>;
  [chave: string]: unknown;
};

export type LinhaExtratoFolha = {
  venda_id?: number;
  nome?: string;
  dacc?: string;
  cnpj?: string;
  classificacao_mei?: string;
  plano?: string;
  dt_pedido?: string;
  dt_inst?: string;
  os?: string;
  situacao?: string;
  churn?: string;
  adiantada?: string;
  valor_comissao?: number | string;
  comissao_tipo?: string;
  [chave: string]: unknown;
};

export type VendedorFolha = {
  vendedor_id?: number;
  vendedor_nome?: string;
  username?: string;
  resumo?: ResumoFolhaVendedor;
  extrato?: LinhaExtratoFolha[];
  [chave: string]: unknown;
};

export type FolhaComissao = {
  periodo?: string;
  vendedores?: VendedorFolha[];
  resultados?: VendedorFolha[];
  results?: VendedorFolha[];
  mes?: number;
  ano?: number;
  erro?: string;
  retry_after_seconds?: number;
  [chave: string]: unknown;
};

export type LinhaAdiantamento = {
  id?: number;
  data?: string;
  vendedor_id?: number;
  vendedor_nome?: string;
  valor?: number;
  quantidade_vendas?: number;
  venda_ids?: number[];
  criado_por?: string;
  data_marcacao?: string;
  cliente?: string;
  os?: string;
  valor_parametro_cnpj?: number;
  [chave: string]: unknown;
};

export type AdiantamentosEsteira = {
  adiantamento_comissao?: LinhaAdiantamento[];
  adiantamento_cnpj?: LinhaAdiantamento[];
  marcacoes_cnpj_esteira?: LinhaAdiantamento[];
  [chave: string]: unknown;
};

export type HistoricoPagamento = {
  ano_mes?: string;
  total_pago_equipe?: number | string;
  total_recebido_ciclo?: number | string;
  diferenca_pago_recebido?: number | string;
  status?: string;
  [chave: string]: unknown;
};

export type ItemHistoricoDetalhe = {
  vendedor_id?: number;
  vendedor_nome?: string;
  total_pago?: number | string;
  total_recebido?: number | string;
  diferenca?: number | string;
  [chave: string]: unknown;
};

export type HistoricoDetalhe = {
  periodo?: string;
  itens?: ItemHistoricoDetalhe[];
  [chave: string]: unknown;
};

export type RelatorioComissionamento = {
  periodo?: string;
  historico_pagamentos?: HistoricoPagamento[];
  [chave: string]: unknown;
};

export type EstadoAcaoComissao = {
  ok?: boolean;
  erro?: string;
  detalhe?: string;
};
