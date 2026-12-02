/** Tipos da esteira multi-tenant (fila + contadores). */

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
  motivo_pendencia?: { id: number; nome: string } | null;
  motivo_pendencia_nome?: string | null;
  data_agendamento?: string | null;
  periodo_agendamento?: string | null;
  data_criacao?: string | null;
  cidade?: string | null;
  estado?: string | null;
};

export type FilaEsteira = {
  count: number;
  next: string | null;
  previous: string | null;
  results: VendaFilaEsteira[];
};

export type AbaEsteira = "todos" | "pendentes" | "agendados";

export const ABAS_ESTEIRA: Array<{ valor: AbaEsteira; rotulo: string }> = [
  { valor: "todos", rotulo: "Todos" },
  { valor: "pendentes", rotulo: "Pendentes" },
  { valor: "agendados", rotulo: "Agendados" },
];

export function abaValida(valor: string | string[] | undefined): AbaEsteira {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  if (bruto === "pendentes" || bruto === "agendados") return bruto;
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
  const data = new Date(`${valor}T12:00:00`);
  return Number.isNaN(data.getTime()) ? valor : DATA.format(data);
}
