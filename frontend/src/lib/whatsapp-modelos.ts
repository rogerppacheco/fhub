/** Tipos do inbox de atendimento WhatsApp da empresa. */

export type TagDaConversa = {
  id: number;
  nome: string;
  cor: string;
};

export type ConversaResumo = {
  id: number;
  conversation_id?: number;
  telefone: string;
  telefone_exibicao: string;
  cliente: string | null;
  venda_id: number | null;
  ultima_mensagem: string;
  ultima_direcao: "ENTRADA" | "SAIDA" | null;
  ultima_em: string | null;
  janela_aberta: boolean;
  janela_ate: string | null;
  aviso_janela?: string;
  bot_pausado: boolean;
  unread_count: number;
  status: string;
  assignee: string | null;
  assignee_id: number | null;
  etapa_funil: string;
  reply_canal: string;
  reply_canal_label: string;
  tags: TagDaConversa[];
  modo?: string;
};

export type MensagemWhatsapp = {
  id: number;
  direcao: "ENTRADA" | "SAIDA";
  direcao_label: string;
  tipo: string;
  tipo_label: string;
  texto: string;
  texto_bruto?: string;
  template_name?: string;
  data_hora: string | null;
  sucesso: boolean;
  erro: string;
  origem: string;
  enviado_por: string | null;
  media_url?: string;
  media_tipo?: string;
};

export type LeadDaConversa = {
  venda_id: number;
  cliente: string | null;
  cpf_cnpj: string | null;
  telefone1?: string;
  telefone2?: string;
  plano: string | null;
  status_tratamento: string | null;
  status_esteira: string | null;
  endereco?: string;
  ordem_servico?: string;
  pedido_pap?: string;
  nao_perturbe?: boolean;
};

export type ConversaDetalhe = ConversaResumo & {
  mensagens: MensagemWhatsapp[];
  has_more?: boolean;
  oldest_id?: number | null;
  canal_oficial_pronto?: boolean;
  aviso_canal?: string;
  pode_texto_livre?: boolean;
  lead?: LeadDaConversa | null;
};

export type ContagemFilas = {
  todas: number;
  minhas: number;
  nao_atribuidas: number;
  bot: number;
  encerradas: number;
  canal_cliente?: number;
  canal_funil?: number;
  janela_aberta?: number;
};

export type ListagemConversas = {
  items: ConversaResumo[];
  has_more: boolean;
  limit: number;
  offset: number;
  loaded: number;
  fila: string;
  filas?: ContagemFilas;
};

export type FilaInbox = "todas" | "minhas" | "nao_atribuidas" | "bot" | "encerradas";

export const FILAS_INBOX: { valor: FilaInbox; rotulo: string }[] = [
  { valor: "todas", rotulo: "Todas" },
  { valor: "minhas", rotulo: "Minhas" },
  { valor: "nao_atribuidas", rotulo: "Sem dono" },
  { valor: "bot", rotulo: "Bot" },
  { valor: "encerradas", rotulo: "Encerradas" },
];

export type EstadoDoEnvio = {
  ok?: boolean;
  erro?: string;
  erros?: Record<string, string>;
  valores?: Record<string, string>;
};

export const ENVIO_INICIAL: EstadoDoEnvio = {};

export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

const DATA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatarQuando(valor: string | null | undefined) {
  if (!valor) return "";
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? valor : DATA.format(data);
}

export function rotuloDoStatus(status: string) {
  switch (status) {
    case "ABERTA":
      return "Aberta";
    case "EM_ATENDIMENTO":
      return "Em atendimento";
    case "BOT":
      return "Bot";
    case "ENCERRADA":
      return "Encerrada";
    default:
      return status || "—";
  }
}

export function telefoneNaUrl(telefone: string) {
  return encodeURIComponent(telefone.replace(/\D/g, ""));
}
