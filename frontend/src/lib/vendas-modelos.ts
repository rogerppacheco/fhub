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
  tem_portabilidade_fixo?: boolean | null;
  numero_fixo_portabilidade?: string | null;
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

export type ContagensStatusVendas = {
  "": number;
  PENDENC: number;
  AGENDADO: number;
  INSTALADA: number;
  CANCELAD: number;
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
  { valor: "equipe", rotulo: "Visão de Equipe" },
  { valor: "minhas", rotulo: "Minhas Vendas" },
  { valor: "dashboard", rotulo: "Dashboard" },
];

export const PILLS_ESTEIRA: { valor: PillEsteira; rotulo: string }[] = [
  { valor: "", rotulo: "Todos" },
  { valor: "PENDENC", rotulo: "Pendentes" },
  { valor: "AGENDADO", rotulo: "Agendados" },
  { valor: "INSTALADA", rotulo: "Instalados" },
  { valor: "CANCELAD", rotulo: "Cancelados" },
];

/**
 * Resolve a aba ativa respeitando o RBAC de equipe:
 * - Quem tem permissão de equipe abre por padrão em `equipe`.
 * - Vendedor restrito sempre faz fallback para `minhas` (inclusive se tentar `?aba=equipe`).
 */
export function abaVendasValida(
  valor: string | string[] | undefined,
  podeVerEquipe = false,
): AbaVendas {
  const v = Array.isArray(valor) ? valor[0] : valor;
  if (v === "dashboard") return "dashboard";
  if (v === "minhas") return "minhas";
  if (v === "equipe" || v === "geral") return podeVerEquipe ? "equipe" : "minhas";
  return podeVerEquipe ? "equipe" : "minhas";
}

export function viewDaAba(aba: AbaVendas): "minhas_vendas" | "geral" {
  return aba === "equipe" ? "geral" : "minhas_vendas";
}

/**
 * Retorna `{ dataInicio, dataFim, ano, mes }` do mês atual no fuso `America/Sao_Paulo`
 * no formato `YYYY-MM-DD`, do dia 01 ao último dia do mês.
 */
export function periodoMesAtualSP(referencia: Date = new Date()): {
  ano: number;
  mes: number;
  dataInicio: string;
  dataFim: string;
} {
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(referencia);
  const ano = Number(partes.find((p) => p.type === "year")?.value ?? referencia.getFullYear());
  const mes = Number(partes.find((p) => p.type === "month")?.value ?? referencia.getMonth() + 1);
  const ultimoDia = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const mm = String(mes).padStart(2, "0");
  const ddFim = String(ultimoDia).padStart(2, "0");
  return {
    ano,
    mes,
    dataInicio: `${ano}-${mm}-01`,
    dataFim: `${ano}-${mm}-${ddFim}`,
  };
}

const DATA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

const DATA_HORA_COMPACTA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

const DATA_CURTA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const DATA_DIA_MES = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
});

const MOEDA_BRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatarMoedaBRL(valor: number | string | null | undefined): string {
  const n = typeof valor === "string" ? Number(valor) : valor;
  if (typeof n !== "number" || !Number.isFinite(n)) return "—";
  return MOEDA_BRL.format(n);
}

export function formatarDataHora(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? valor : DATA.format(data);
}

export function formatarDataHoraCompacta(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return DATA_HORA_COMPACTA.format(data).replace(",", "");
}

export function formatarData(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor.includes("T") ? valor : `${valor}T12:00:00`);
  return Number.isNaN(data.getTime()) ? valor : DATA_CURTA.format(data);
}

export function formatarDiaMes(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor.includes("T") ? valor : `${valor}T12:00:00`);
  return Number.isNaN(data.getTime()) ? valor : DATA_DIA_MES.format(data);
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

export type DiretoriaDashboardData = {
  faturamento_real: number;
  faturamento_projetado: number;
  ticket_medio?: number;
  margem_estimada?: number;
  margem_percentual?: number;
  mix_velocidade?: Record<string, number>;
  mix_pagamento?: Record<string, number>;
};

export type DashboardResumo = {
  periodo?: string;
  data_inicio?: string;
  data_fim?: string;
  meta?: number;
  total_vendas?: number;
  total_instaladas?: number;
  comissao_estimada?: number;
  projecao_vendas?: number;
  projecao_instaladas?: number;
  projecao_comissao?: number;
  percentual_meta?: number;
  percentual_aproveitamento?: number;
  status_bateu_meta?: boolean;
  exibir_comissao?: boolean;
  exibir_financeiro?: boolean;
  status_detalhado?: Record<string, number>;
  diretoria_data?: DiretoriaDashboardData;
  [chave: string]: unknown;
};
