/** Tipos e helpers do módulo Esteira de Vendas. */

export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

export type AbaEsteira =
  | "TODOS"
  | "AGENDADO"
  | "PENDEN"
  | "INSTALADAS"
  | "VENDAS_TOTAIS"
  | "GESTAO_APROVEITAMENTO"
  | "CHURN_TRATAMENTO"
  | "TEMPO_TRATAMENTO";

export const ABAS_ESTEIRA: { valor: AbaEsteira; rotulo: string; gestao?: boolean }[] = [
  { valor: "TODOS", rotulo: "Todos" },
  { valor: "AGENDADO", rotulo: "Agendados" },
  { valor: "PENDEN", rotulo: "Pendentes" },
  { valor: "INSTALADAS", rotulo: "Instaladas" },
  { valor: "VENDAS_TOTAIS", rotulo: "Vendas Totais", gestao: true },
  { valor: "GESTAO_APROVEITAMENTO", rotulo: "Gestão", gestao: true },
  { valor: "CHURN_TRATAMENTO", rotulo: "Churn", gestao: true },
  { valor: "TEMPO_TRATAMENTO", rotulo: "Tempo" },
];

export type VendaEsteira = {
  id: number;
  cliente_nome_razao_social?: string | null;
  cliente_cpf_cnpj?: string | null;
  telefone1?: string | null;
  telefone2?: string | null;
  ordem_servico?: string | null;
  plano_nome?: string | null;
  vendedor_nome?: string | null;
  status_esteira?: number | { id: number; nome: string } | null;
  status_esteira_nome?: string | null;
  status_esteira_id?: number | null;
  motivo_pendencia?: number | { id: number; nome: string; tipo_pendencia?: string } | null;
  motivo_pendencia_nome?: string | null;
  motivo_pendencia_tipo?: string | null;
  status_agendamento?: number | { id: number; nome: string } | null;
  status_agendamento_nome?: string | null;
  data_agendamento?: string | null;
  periodo_agendamento?: string | null;
  data_instalacao?: string | null;
  data_criacao?: string | null;
  logradouro?: string | null;
  numero_residencia?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  cep?: string | null;
  observacoes?: string | null;
  vendedor_lista_agendamento_status?: string | null;
  data_envio_lista_agendamento?: string | null;
  data_resposta_lista_agendamento?: string | null;
  vendedor_lista_reagendar_data?: string | null;
  vendedor_lista_reagendar_turno?: string | null;
  nio_reagendamento_status?: string | null;
  pap_status_primario?: string | null;
  [chave: string]: unknown;
};

export type ContadoresEsteira = {
  todos?: number;
  agendados?: number;
  pendentes?: number;
  [chave: string]: unknown;
};

export type ConfigEsteira = {
  whatsapp_backoffice?: string;
  pode_editar?: boolean;
  relatorio_pendencia_cliente_ativo?: boolean;
  relatorio_pendencia_cliente_horario_1?: string;
  relatorio_pendencia_cliente_horario_2?: string;
  grupos?: Array<{ id: number; nome: string; chat_id: string }>;
  grupos_selecionados?: number[];
  [chave: string]: unknown;
};

export type EstadoAcaoEsteira = {
  ok?: boolean;
  erro?: string;
  erros?: Record<string, string>;
  detalhe?: string;
  id?: number;
};

export const ACAO_ESTEIRA_INICIAL: EstadoAcaoEsteira = {};

export function abaEsteiraValida(valor: string | string[] | undefined): AbaEsteira {
  const v = Array.isArray(valor) ? valor[0] : valor;
  const hit = ABAS_ESTEIRA.find((a) => a.valor === v);
  return hit?.valor ?? "TODOS";
}

/** flow= da listagem de vendas conforme a aba. */
export function flowDaAba(aba: AbaEsteira): string {
  if (aba === "INSTALADAS") return "esteira_instaladas";
  if (aba === "VENDAS_TOTAIS") return "esteira_todas";
  return "esteira";
}

export function statusFiltroDaAba(aba: AbaEsteira): string | undefined {
  if (aba === "AGENDADO") return "AGENDADO";
  if (aba === "PENDEN") return "PENDEN";
  return undefined;
}

const DATA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatarDataCurta(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor.includes("T") ? valor : `${valor}T12:00:00`);
  return Number.isNaN(data.getTime()) ? valor : DATA.format(data);
}

export function nomeStatusEsteira(v: VendaEsteira) {
  if (v.status_esteira_nome) return v.status_esteira_nome;
  if (v.status_esteira && typeof v.status_esteira === "object") return v.status_esteira.nome;
  return "—";
}

export function idStatusEsteira(v: VendaEsteira): number | "" {
  if (typeof v.status_esteira_id === "number") return v.status_esteira_id;
  if (typeof v.status_esteira === "number") return v.status_esteira;
  if (v.status_esteira && typeof v.status_esteira === "object") return v.status_esteira.id;
  return "";
}

export function nomeMotivo(v: VendaEsteira) {
  if (v.motivo_pendencia_nome) return v.motivo_pendencia_nome;
  if (v.motivo_pendencia && typeof v.motivo_pendencia === "object") return v.motivo_pendencia.nome;
  return "—";
}

export function tipoMotivo(v: VendaEsteira) {
  if (v.motivo_pendencia_tipo) return v.motivo_pendencia_tipo;
  if (v.motivo_pendencia && typeof v.motivo_pendencia === "object") {
    return v.motivo_pendencia.tipo_pendencia || "";
  }
  return "";
}

export function rotuloPeriodo(periodo: string | null | undefined) {
  if (!periodo) return "";
  const p = periodo.toUpperCase();
  if (p === "MANHA" || p === "MANHÃ") return "Manhã";
  if (p === "TARDE") return "Tarde";
  return periodo;
}

export function rotuloListaAgendamento(v: VendaEsteira) {
  const st = (v.vendedor_lista_agendamento_status || "").toUpperCase();
  if (st === "CIENTE") return "Ciente";
  if (st === "REAGENDAR") {
    const d = v.vendedor_lista_reagendar_data;
    const t = rotuloPeriodo(v.vendedor_lista_reagendar_turno);
    if (d && t) return `Reagendar — ${formatarDataCurta(d)} ${t}`;
    if (d) return `Reagendar — ${formatarDataCurta(d)}`;
    return "Reagendar";
  }
  if (v.data_envio_lista_agendamento && !v.data_resposta_lista_agendamento) return "Aguardando";
  return "—";
}

export function enderecoVenda(v: VendaEsteira) {
  return [v.logradouro, v.numero_residencia, v.bairro, v.cidade && v.estado ? `${v.cidade}/${v.estado}` : v.cidade, v.cep]
    .filter(Boolean)
    .join(", ");
}
