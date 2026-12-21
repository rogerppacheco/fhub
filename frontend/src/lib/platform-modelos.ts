import type {
  ConsumoParcial,
  DiagnosticoConsumo,
  FaixaPedidoPap,
  VendaPendenteConsumo,
} from "./billing-modelos";

/** Tipos do Control Plane SaaS (`/platform`). */

export const FAIXAS_PADRAO_SIMULADOR: FaixaPedidoPap[] = [
  { ate: 99, valor_unitario: "0.70" },
  { ate: 199, valor_unitario: "0.60" },
  { ate: 299, valor_unitario: "0.50" },
  { ate: 399, valor_unitario: "0.40" },
  { ate: 499, valor_unitario: "0.30" },
  { ate: null, valor_unitario: "0.20" },
];

export type PlatformDashboardData = {
  mrr: string;
  recebido_mes: string;
  inadimplencia_mes: {
    valor: string;
    quantidade: number;
  };
  tenants: {
    total: number;
    ativos: number;
    trial: number;
    past_due: number;
    suspended: number;
    canceled: number;
    inativos: number;
  };
};

export type PlatformPlan = {
  id: number;
  nome: string;
  preco_mensal?: string;
  max_usuarios: number;
  ativo: boolean;
  stripe_product_id?: string;
  stripe_price_id?: string;
  features?: Record<string, unknown>;
  dias_carencia_padrao?: number;
  cobra_por_uso?: boolean;
  valor_setup?: string;
  modo_faixa_pedido?: "GRADUADO" | "VOLUME";
  faixas_pedido_pap?: FaixaPedidoPap[];
  valor_venda_instalada?: string;
};

export type PlatformTenantAssinatura = {
  id?: number;
  status: string;
  plano: number;
  plano_nome: string;
  preco_mensal?: string;
  max_usuarios: number;
  data_vencimento: string;
  current_period_end?: string | null;
  dias_carencia?: number;
  inicio_cobranca_variavel?: string | null;
  cobra_por_uso?: boolean;
  stripe_customer_id?: string | null;
  stripe_subscription_id?: string | null;
  bloqueada?: boolean;
};

export type PlatformTenant = {
  id: number;
  slug: string;
  nome: string;
  cnpj: string;
  email_financeiro?: string | null;
  ativo: boolean;
  status: string;
  stripe_customer_id?: string | null;
  matriz: boolean;
  criado_em: string;
  usuarios_ativos: number;
  gestor_pendente?: string | null;
  assinatura: PlatformTenantAssinatura | null;
};

export type PlatformTeamUser = {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  nome: string;
  email: string;
  platform_role: "PLATFORM_ADMIN" | "PLATFORM_SUPPORT" | null;
  is_superuser?: boolean;
  is_active: boolean;
  last_login: string | null;
  date_joined: string;
};

export type PlatformClientUser = {
  id: number;
  username: string;
  nome: string;
  email: string;
  perfil_nome: string | null;
  is_active: boolean;
  obriga_troca_senha: boolean;
  last_login: string | null;
};

export type PlatformInvoice = {
  id: number;
  empresa: number;
  empresa_nome: string;
  empresa_slug: string;
  assinatura: number | null;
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

export type PlatformConsumoLancamento = {
  id: number;
  stripe_invoice_id: string;
  venda_id: number;
  pedido_pap_snapshot: string;
  tipo_evento: "PEDIDO_PAP" | "VENDA_INSTALADA";
  competencia_inicio: string;
  competencia_fim: string;
  criado_em: string;
};

export type PlatformUsagePreview = {
  empresa: {
    id: number;
    slug: string;
    nome: string;
  };
  plano: PlatformPlan;
  assinatura: {
    id: number;
    status: string;
    inicio_cobranca_variavel: string | null;
    current_period_end: string | null;
    data_vencimento: string;
  };
  previa: ConsumoParcial;
  diagnostico?: DiagnosticoConsumo;
  vendas_pendentes?: VendaPendenteConsumo[];
  ultimos_lancamentos: PlatformConsumoLancamento[];
  faturas_recentes: PlatformInvoice[];
};

export type PlatformStripeStatus = {
  configured: boolean;
  mode: "test" | "live" | "unconfigured";
  webhook_configured: boolean;
};

export type PlatformWebhookLog = {
  id: number;
  provider: string;
  event_id: string;
  event_type: string;
  status: "RECEIVED" | "PROCESSED" | "IGNORED" | "FAILED";
  error_message: string;
  processed_at: string;
};

export type PlatformAuditLogItem = {
  id: number;
  usuario: number | null;
  usuario_username: string | null;
  acao: string;
  tenant_alvo: number | null;
  tenant_slug: string | null;
  tenant_nome: string | null;
  metadados: Record<string, unknown>;
  ip: string | null;
  timestamp: string;
};

export const STATUS_TENANT_OPCOES = [
  { valor: "", rotulo: "Todos os status" },
  { valor: "ACTIVE", rotulo: "Ativa" },
  { valor: "TRIAL", rotulo: "Período de teste" },
  { valor: "PAST_DUE", rotulo: "Em atraso" },
  { valor: "SUSPENDED", rotulo: "Suspensa" },
  { valor: "CANCELED", rotulo: "Cancelada" },
];

export const STATUS_ASSINATURA_OPCOES = [
  { valor: "trial", rotulo: "Período de teste (TRIAL)" },
  { valor: "active", rotulo: "Ativa (ACTIVE)" },
  { valor: "past_due", rotulo: "Em atraso (PAST_DUE)" },
  { valor: "suspended", rotulo: "Suspensa (SUSPENDED)" },
  { valor: "canceled", rotulo: "Cancelada (CANCELED)" },
  { valor: "pending_payment", rotulo: "Aguardando pagamento" },
];

export function formatarMoedaBRL(valor: string | number | undefined | null): string {
  const num = Number(valor ?? 0);
  if (Number.isNaN(num)) return "R$ 0,00";
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(num);
}

export function formatarDataHoraBR(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(d);
}
