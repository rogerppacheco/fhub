/** Tipos e helpers do módulo Auditoria (sem I/O). */

export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

export type AbaAuditoria = "lista" | "inclusao" | "resumo" | "tempo" | "ligacoes";

export const ABAS_AUDITORIA: { valor: AbaAuditoria; rotulo: string }[] = [
  { valor: "lista", rotulo: "Lista" },
  { valor: "inclusao", rotulo: "Inclusão" },
  { valor: "resumo", rotulo: "Resumo" },
  { valor: "tempo", rotulo: "Tempo tratamento" },
  { valor: "ligacoes", rotulo: "Histórico ligações" },
];

export type ContagemStatus = {
  id: number | null;
  nome: string;
  qtd: number;
};

export type VendaFilaAuditoria = {
  id: number;
  cliente_nome_razao_social?: string | null;
  cliente_cpf_cnpj?: string | null;
  telefone1?: string | null;
  telefone2?: string | null;
  plano_nome?: string | null;
  status_tratamento?: number | { id: number; nome?: string } | null;
  status_tratamento_nome?: string | null;
  vendedor_nome?: string | null;
  ordem_servico?: string | null;
  data_criacao: string;
  auditor_atual_nome?: string | null;
  auditor_atual_id?: number | null;
  nome_mae?: string | null;
  data_nascimento?: string | null;
  cep?: string | null;
  logradouro?: string | null;
  numero_residencia?: string | null;
  complemento?: string | null;
  bairro?: string | null;
  cidade?: string | null;
  estado?: string | null;
  observacoes?: string | null;
  forma_pagamento_nome?: string | null;
  cliente_email?: string | null;
  data_agendamento?: string | null;
  periodo_agendamento?: string | null;
  biometria_aprovada?: boolean | null;
  biometria_consultada_em?: string | null;
  biometria_data_apta?: string | null;
  tem_fixo?: boolean | null;
  tem_portabilidade_fixo?: boolean | null;
  numero_fixo_portabilidade?: string | null;
  ponto_referencia?: string | null;
  mes_nascimento_pap?: number | null;
  cpf_representante_legal?: string | null;
  nome_representante_legal?: string | null;
  banco_dacc?: string | null;
  agencia_dacc?: string | null;
  conta_dacc?: string | null;
  digito_dacc?: string | null;
  cliente_confirmou_auditoria?: boolean | null;
  protocolo_confirmacao_auditoria?: string | null;
  data_confirmacao_auditoria?: string | null;
  data_ultima_alteracao?: string | null;
};

export type ResultadoBiometria = {
  ok?: boolean;
  aprovada?: boolean;
  data_mais_recente_apta?: string | null;
  registros?: Array<Record<string, unknown>>;
  error?: string;
  detail?: string;
};

export type StatusBuscaPap = {
  id?: number;
  busca_id?: number;
  status?: string;
  em_andamento?: boolean;
  encontrados?: number;
  novos?: number;
  mensagem?: string;
  tela_login?: string | null;
  error?: string;
  detail?: string;
};

export type FilaAuditoria = {
  count: number;
  next: string | null;
  previous: string | null;
  results: VendaFilaAuditoria[];
  contagem_status: ContagemStatus[];
};

export type ResumoAuditoria = {
  periodo: { primeiro_dia: string; ultimo_dia: string; mes_ano: string };
  total_vendas_mes: number;
  total_envios_resumo: number;
  total_confirmacoes: number;
  lista_por_bo: { username: string; tratou: number; enviou: number; confirmaram: number }[];
};

export type DemandaInclusao = {
  id: number;
  protocolo: string;
  status: string;
  telefone_solicitante?: string;
  solicitante_nome?: string;
  auditor_nome?: string;
  cidade?: string;
  uf?: string;
  cep?: string;
  logradouro?: string;
  numero?: string;
  qtd_arquivos?: number;
  criado_em?: string | null;
  enviado_em?: string | null;
  erro_mensagem?: string;
};

export type ListaInclusao = { count: number; results: DemandaInclusao[] };

export type LinhaTempoTratamento = {
  usuario?: string;
  username?: string;
  qtd?: number;
  media?: number;
  mediana?: number;
  outliers?: number;
  [chave: string]: unknown;
};

export type RelatorioTempo = {
  data_ref: string;
  modulo: string | null;
  metricas: {
    data_ref?: string;
    modulos?: Record<
      string,
      {
        linhas?: LinhaTempoTratamento[];
        qtd?: number;
        media?: number;
        mediana?: number;
        outliers?: number;
      }
    >;
    total_geral?: { qtd?: number; media?: number; mediana?: number };
  };
  mensagem?: string;
  pode_enviar_whatsapp?: boolean;
};

export type LigacaoHistorico = {
  id: number;
  venda_id?: number | null;
  cliente_nome?: string | null;
  cliente_cpf_cnpj?: string | null;
  status?: string | null;
  provedor?: string | null;
  numero_destino?: string | null;
  duracao_segundos?: number | null;
  auditor?: string | null;
  criado_em?: string | null;
  link_gravacao_onedrive?: string | null;
  link_gravacao_provedor?: string | null;
  status_tratamento_nome?: string | null;
  status_esteira_nome?: string | null;
};

export type HistoricoLigacoes = {
  count: number;
  page: number;
  page_size: number;
  total_pages: number;
  data_inicio?: string | null;
  data_fim?: string | null;
  results: LigacaoHistorico[];
};

export type EstadoAcaoAuditoria = {
  ok?: boolean;
  erro?: string;
  detalhe?: string;
  valores?: Record<string, string>;
};

export const ACAO_INICIAL: EstadoAcaoAuditoria = {};

const DATA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "America/Sao_Paulo",
});

const DATA_COMPACTA = new Intl.DateTimeFormat("pt-BR", {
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

export function formatarDataHora(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? valor : DATA.format(data);
}

export function formatarDataHoraCompacta(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor);
  if (Number.isNaN(data.getTime())) return valor;
  return DATA_COMPACTA.format(data).replace(",", "");
}

export function hojeIsoSaoPaulo(offsetDias = 0): string {
  const ref = new Date(Date.now() + offsetDias * 86_400_000);
  const partes = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(ref);
  const y = partes.find((p) => p.type === "year")?.value ?? "2026";
  const m = partes.find((p) => p.type === "month")?.value ?? "01";
  const d = partes.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function saudacaoSaoPaulo(ref: Date = new Date()): "Bom dia" | "Boa tarde" | "Boa noite" {
  const horaStr = new Intl.DateTimeFormat("pt-BR", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    hour12: false,
  }).format(ref);
  const h = Number(horaStr);
  if (Number.isFinite(h) && h < 12) return "Bom dia";
  if (Number.isFinite(h) && h < 18) return "Boa tarde";
  return "Boa noite";
}

export function validarFormatoOs(valor: string): boolean {
  const v = valor.trim();
  if (!v) return false;
  return /^(\d{8}|\d-\d{12})$/.test(v);
}

export function formatarData(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor.length === 10 ? `${valor}T12:00:00` : valor);
  return Number.isNaN(data.getTime()) ? valor : DATA_CURTA.format(data);
}

export function formatarDuracao(segundos: number | null | undefined) {
  if (segundos == null || Number.isNaN(segundos) || segundos < 0) return "—";
  const total = Math.round(segundos);
  const min = Math.floor(total / 60);
  const seg = total % 60;
  if (min >= 60) {
    const h = Math.floor(min / 60);
    return `${h}h${String(min % 60).padStart(2, "0")}m`;
  }
  if (min > 0) return `${min}m${String(seg).padStart(2, "0")}s`;
  return `${seg}s`;
}

export function formatarSegundosMedios(segundos: number | null | undefined) {
  return formatarDuracao(segundos);
}

export function abaValida(valor: string | string[] | undefined): AbaAuditoria {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  return ABAS_AUDITORIA.some((a) => a.valor === bruto) ? (bruto as AbaAuditoria) : "lista";
}

export function nomeStatusTratamento(venda: VendaFilaAuditoria) {
  if (venda.status_tratamento_nome) return venda.status_tratamento_nome;
  if (venda.status_tratamento && typeof venda.status_tratamento === "object") {
    return venda.status_tratamento.nome || "—";
  }
  return "—";
}

/**
 * Converte a rota relativa da API (/api/crm/auditoria/ligacoes/<id>/gravacao/) ou chave opaca
 * fhub/emp_... para o Route Handler autenticado do Next.js (/t/<slug>/auditoria/ligacoes/<id>/gravacao),
 * preservando abertura direta para URLs legadas externas (ex.: https://...r2.dev/...).
 */
export function resolverUrlGravacaoAuditoria(
  slug: string,
  ligacaoId: number | string,
  linkGravacaoOnedrive?: string | null,
  linkGravacaoProvedor?: string | null,
): string | null {
  const bruto = (linkGravacaoOnedrive || linkGravacaoProvedor || "").trim();
  if (!bruto) return null;
  if (
    bruto.startsWith("/api/crm/auditoria/ligacoes/") ||
    bruto.startsWith("fhub/emp_")
  ) {
    return `/t/${slug}/auditoria/ligacoes/${ligacaoId}/gravacao`;
  }
  return bruto;
}
