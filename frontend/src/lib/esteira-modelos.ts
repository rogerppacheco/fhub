/** Tipos da esteira multi-tenant (fila + contadores + abas especiais). */

export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

export type StatusEsteiraContagem = {
  id: number;
  nome: string;
  count: number;
};

export type ContadoresEsteira = {
  todos: number;
  pendentes: number;
  agendados: number;
  agendados_total: number;
  status_todos: StatusEsteiraContagem[];
  datas: Record<string, number>;
  motivos_pendentes?: Array<{
    id: number;
    nome: string;
    tipo_pendencia: string;
    count: number;
  }>;
  sem_motivo_pendentes?: number;
};

export type VendaFilaEsteira = {
  id: number;
  cliente_nome_razao_social?: string | null;
  cliente_cpf_cnpj?: string | null;
  telefone1?: string | null;
  plano_nome?: string | null;
  vendedor_nome?: string | null;
  ordem_servico?: string | null;
  status_esteira?: { id: number; nome: string; cor?: string } | null;
  status_esteira_nome?: string | null;
  motivo_pendencia?: { id: number; nome: string; tipo_pendencia?: string } | null;
  motivo_pendencia_nome?: string | null;
  data_agendamento?: string | null;
  periodo_agendamento?: string | null;
  status_agendamento?: { id: number; nome: string } | null;
  status_agendamento_nome?: string | null;
  data_criacao?: string | null;
  data_abertura?: string | null;
  data_instalacao?: string | null;
  cidade?: string | null;
  estado?: string | null;
  cliente_reagendar_status?: string | null;
  resposta_posso_antecipar?: string | null;
  resposta_posso_reagendar?: string | null;
};

export type FilaEsteira = {
  count: number;
  next: string | null;
  previous: string | null;
  results: VendaFilaEsteira[];
};

export type AbaEsteira =
  | "todos"
  | "agendados"
  | "pendentes"
  | "instaladas"
  | "vendas_totais"
  | "gestao"
  | "churn"
  | "tempo";

export const ABAS_ESTEIRA: Array<{ valor: AbaEsteira; rotulo: string; titulo?: string }> = [
  { valor: "todos", rotulo: "Todos" },
  { valor: "agendados", rotulo: "Agendados" },
  { valor: "pendentes", rotulo: "Pendentes" },
  {
    valor: "instaladas",
    rotulo: "Instaladas",
    titulo: "Vendas já instaladas – ajustar Data instalação (no cliente)",
  },
  { valor: "vendas_totais", rotulo: "Vendas Totais" },
  { valor: "gestao", rotulo: "Gestão" },
  { valor: "churn", rotulo: "Churn" },
  { valor: "tempo", rotulo: "Tempo", titulo: "Tempo de tratamento na esteira" },
];

const ABAS_SET = new Set(ABAS_ESTEIRA.map((a) => a.valor));

export function abaValida(valor: string | string[] | undefined): AbaEsteira {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  if (bruto && ABAS_SET.has(bruto as AbaEsteira)) return bruto as AbaEsteira;
  return "todos";
}

export function nomeStatusEsteira(venda: VendaFilaEsteira) {
  return venda.status_esteira_nome ?? venda.status_esteira?.nome ?? "—";
}

export function nomeMotivoPendencia(venda: VendaFilaEsteira) {
  return venda.motivo_pendencia_nome ?? venda.motivo_pendencia?.nome ?? "—";
}

const DATA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatarData(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(`${valor.slice(0, 10)}T12:00:00`);
  return Number.isNaN(data.getTime()) ? valor : DATA.format(data);
}

export type GestaoAproveitamento = {
  mes_referencia?: string;
  resumo?: {
    total_abertas?: number;
    instaladas?: number;
    aproveitamento?: number;
    pendentes?: number;
    agendadas?: number;
    canceladas?: number;
  };
  pendencias_por_motivo?: Array<{ tipo: string; motivo: string; qtd: number }>;
  por_vendedor?: Array<{
    vendedor_id?: number;
    vendedor_nome?: string;
    abertas?: number;
    instaladas?: number;
    aproveitamento?: number;
    pendentes?: number;
    agendadas?: number;
    canceladas?: number;
  }>;
  detail?: string;
};

export type ChurnTratamento = {
  mes_referencia?: string;
  meses?: Array<{ mes: string; total: number }>;
  results?: Array<{
    id?: number;
    os?: string;
    cpf_cnpj?: string;
    cliente_nome?: string;
    vendedor_nome?: string;
    status_esteira?: string;
    dt_retirada?: string | null;
    situacao_nio?: string;
    debito?: {
      qtd_vencidas?: number;
      valor_vencido?: number;
      qtd_a_vencer?: number;
      valor_a_vencer?: number;
    } | null;
  }>;
  count?: number;
  ranking?: Array<{ vendedor_nome?: string; qtd?: number }>;
  detail?: string;
};

export type ConfigEsteira = {
  whatsapp_backoffice?: string;
  relatorio_pendencia_cliente_ativo?: boolean;
  relatorio_pendencia_cliente_horario_1?: string;
  relatorio_pendencia_cliente_horario_2?: string;
};

export type JobStatusEsteira = {
  status?: string;
  progresso?: number;
  total?: number;
  processados?: number;
  mensagem?: string;
  detail?: string;
};
