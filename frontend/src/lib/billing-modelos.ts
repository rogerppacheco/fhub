/** Tipos da página `/t/[slug]/meu-plano` (Billing do tenant). */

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
  planos_disponiveis: PlanoSaaSCliente[];
  faturas: FaturaCliente[];
  pode_gerenciar_pagamento: boolean;
};
