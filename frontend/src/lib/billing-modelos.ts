/** Tipos da página `/t/[slug]/meu-plano` (Billing do tenant). */

export type FaixaPedidoPap = {
  ate: number | null;
  valor_unitario: string;
};

export type DetalheFaixaConsumo = {
  de: number;
  ate: number | null;
  quantidade: number;
  valor_unitario: string;
  subtotal: string;
};

export type DiagnosticoConsumo = {
  total_vendas_ativas: number;
  vendas_com_identificador_pedido_total: number;
  vendas_com_pedido_pap_total: number;
  vendas_com_ordem_servico_total: number;
  vendas_instaladas_status_valido_total: number;
  pedidos_pap_antes_do_corte: number;
  instaladas_antes_do_corte: number;
  pedidos_pap_ja_faturados: number;
  instaladas_ja_faturadas: number;
  vendas_criadas_mes_atual: number;
  vendas_mes_sem_identificador_pedido: number;
  pedidos_mes_antes_do_corte: number;
  instaladas_mes_antes_do_corte: number;
};

export type VendaPendenteConsumo = {
  venda_id: number;
  pedido_pap: string;
  tipo: "PEDIDO_PAP" | "VENDA_INSTALADA";
  data: string | null;
  status_esteira: string;
};

export type ConsumoParcial = {
  cobra_por_uso: boolean;
  marco_corte_definido: boolean;
  inicio_cobranca_variavel: string | null;
  referencia_ate: string;
  modo_faixa_pedido: "GRADUADO" | "VOLUME";
  mensalidade_fixa: string;
  valor_setup: string;
  pedidos_pap: {
    quantidade: number;
    subtotal: string;
    faixas: DetalheFaixaConsumo[];
  };
  vendas_instaladas: {
    quantidade: number;
    valor_unitario: string;
    subtotal: string;
  };
  total_variavel: string;
  total_estimado: string;
  amostra_pedidos?: Array<{
    venda_id: number;
    pedido_pap: string;
    ordem_servico?: string;
    data_referencia: string | null;
  }>;
  amostra_instaladas?: Array<{
    venda_id: number;
    pedido_pap: string;
    ordem_servico?: string;
    data_instalacao: string | null;
    status_esteira: string;
  }>;
  vendas_pendentes?: VendaPendenteConsumo[];
  diagnostico?: DiagnosticoConsumo;
};

export type PlanoSaaSCliente = {
  id: number;
  nome: string;
  preco_mensal: string;
  max_usuarios: number;
  ativo: boolean;
  stripe_product_id: string;
  stripe_price_id: string;
  features: Record<string, unknown>;
  dias_carencia_padrao: number;
  cobra_por_uso?: boolean;
  valor_setup?: string;
  modo_faixa_pedido?: "GRADUADO" | "VOLUME";
  faixas_pedido_pap?: FaixaPedidoPap[];
  valor_venda_instalada?: string;
};

export type AssinaturaCliente = {
  id: number;
  status: string;
  plano: PlanoSaaSCliente;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_end: string | null;
  data_vencimento: string;
  dias_carencia: number;
  past_due_since: string | null;
  inicio_cobranca_variavel?: string | null;
  bloqueada: boolean;
  dentro_da_carencia: boolean;
};

export type FaturaCliente = {
  id: number;
  stripe_invoice_id: string;
  valor: string;
  moeda: string;
  vencimento: string | null;
  pago_em: string | null;
  status: "DRAFT" | "OPEN" | "PAID" | "VOID" | "UNCOLLECTIBLE";
  hosted_invoice_url: string;
  invoice_pdf: string;
  descricao?: string;
  detalhes_consumo?: Record<string, unknown>;
  criado_em: string;
};

export type MeuPlanoPayload = {
  empresa: {
    id: number;
    slug: string;
    nome: string;
    status: string;
  };
  assinatura: AssinaturaCliente;
  consumo_parcial?: ConsumoParcial | null;
  planos_disponiveis: PlanoSaaSCliente[];
  faturas: FaturaCliente[];
  pode_gerenciar_pagamento: boolean;
};
