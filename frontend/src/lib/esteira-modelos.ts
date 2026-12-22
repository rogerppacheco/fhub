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

export type PermissoesAbasEsteira = {
  vendasTotais: boolean;
  gestao: boolean;
  churn: boolean;
  tempo: boolean;
};

export const ABAS_ESTEIRA: {
  valor: AbaEsteira;
  rotulo: string;
  permissao?: keyof PermissoesAbasEsteira;
}[] = [
  { valor: "TODOS", rotulo: "Todos" },
  { valor: "AGENDADO", rotulo: "Agendados" },
  { valor: "PENDEN", rotulo: "Pendentes" },
  { valor: "INSTALADAS", rotulo: "Instaladas" },
  { valor: "VENDAS_TOTAIS", rotulo: "Vendas Totais", permissao: "vendasTotais" },
  { valor: "GESTAO_APROVEITAMENTO", rotulo: "Gestão", permissao: "gestao" },
  { valor: "CHURN_TRATAMENTO", rotulo: "Churn", permissao: "churn" },
  { valor: "TEMPO_TRATAMENTO", rotulo: "Tempo", permissao: "tempo" },
];

export type VendaEsteira = {
  id: number;
  cliente_nome_razao_social?: string | null;
  cliente_cpf_cnpj?: string | null;
  telefone1?: string | null;
  telefone2?: string | null;
  ordem_servico?: string | null;
  plano_nome?: string | null;
  vendedor?: number | null;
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
  [chave: string]: unknown;
};

export type MotivoContadorEsteira = {
  id: number;
  nome: string;
  tipo_pendencia: string;
  count: number;
};

export type ContadoresEsteira = {
  todos?: number;
  agendados?: number;
  pendentes?: number;
  datas?: Record<string, number>;
  motivos_pendentes?: MotivoContadorEsteira[];
  sem_motivo_pendentes?: number;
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

export type PreviaReagendarCliente = {
  total: number;
  sem_telefone: number;
  aguardando_resposta: number;
  a_enviar: number;
  limite: number;
  iniciado?: boolean;
};

export type EstadoAcaoEsteira = {
  ok?: boolean;
  erro?: string;
  erros?: Record<string, string>;
  detalhe?: string;
  id?: number;
  previa?: PreviaReagendarCliente;
  nonce?: number;
};

export const ACAO_ESTEIRA_INICIAL: EstadoAcaoEsteira = {};

export function abaEsteiraValida(valor: string | string[] | undefined): AbaEsteira {
  const v = Array.isArray(valor) ? valor[0] : valor;
  const hit = ABAS_ESTEIRA.find((a) => a.valor === v);
  return hit?.valor ?? "TODOS";
}

export function podeAcessarAbaEsteira(
  aba: AbaEsteira,
  permissoes: PermissoesAbasEsteira,
): boolean {
  const item = ABAS_ESTEIRA.find((a) => a.valor === aba);
  if (!item?.permissao) return true;
  return Boolean(permissoes[item.permissao]);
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

const DATA_CURTA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
});

const ISO_SAO_PAULO = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function hojeIsoSaoPaulo(): string {
  return ISO_SAO_PAULO.format(new Date());
}

export function formatarDataCurta(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor.includes("T") ? valor : `${valor}T12:00:00`);
  return Number.isNaN(data.getTime()) ? valor : DATA.format(data);
}

export function formatarDataDiaMes(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor.includes("T") ? valor : `${valor}T12:00:00`);
  return Number.isNaN(data.getTime()) ? valor : DATA_CURTA.format(data);
}

export function formatarDuracaoSegundos(segundos: unknown): string {
  const n = Number(segundos);
  if (!Number.isFinite(n) || n <= 0) return "0s";
  const total = Math.round(n);
  const horas = Math.floor(total / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  const seg = total % 60;
  if (horas > 0) return `${horas}h ${String(minutos).padStart(2, "0")}m`;
  if (minutos > 0) return `${minutos}m ${String(seg).padStart(2, "0")}s`;
  return `${seg}s`;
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

export function idMotivoPendencia(v: VendaEsteira): number | "" {
  if (typeof v.motivo_pendencia === "number") return v.motivo_pendencia;
  if (v.motivo_pendencia && typeof v.motivo_pendencia === "object") return v.motivo_pendencia.id;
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
    if (d && t) return `Reag. ${formatarDataDiaMes(d)} ${t}`;
    if (d) return `Reag. ${formatarDataDiaMes(d)}`;
    return "Reagendar";
  }
  if (v.data_envio_lista_agendamento && !v.data_resposta_lista_agendamento) return "Aguardando";
  return "—";
}

export function enderecoVenda(v: VendaEsteira) {
  return [
    v.logradouro,
    v.numero_residencia,
    v.bairro,
    v.cidade && v.estado ? `${v.cidade}/${v.estado}` : v.cidade,
    v.cep,
  ]
    .filter(Boolean)
    .join(", ");
}

export function classeSelectStatusEsteira(nomeStatus: string): string {
  const s = nomeStatus.toUpperCase();
  if (s.includes("INSTALAD")) {
    return "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200";
  }
  if (s.includes("AGENDAD")) {
    return "border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-200";
  }
  if (s.includes("PENDEN")) {
    return "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200";
  }
  if (s.includes("CANCEL")) {
    return "border-rose-300 bg-rose-50 text-rose-900 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-200";
  }
  return "border-border bg-background text-foreground";
}
