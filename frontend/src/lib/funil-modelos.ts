/** Tipos do Funil multi-tenant (histórico PAP + tentativas WPP + mailings). */

export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

export type AbaFunil =
  | "interesse"
  | "prevenda"
  | "venda"
  | "churn"
  | "bio"
  | "mailing"
  | "tentativas";

export const ABAS_FUNIL: Array<{ valor: AbaFunil; rotulo: string; tipoPap?: string }> = [
  { valor: "interesse", rotulo: "Interesse", tipoPap: "INTERESSE" },
  { valor: "prevenda", rotulo: "Pré-venda", tipoPap: "PRE_VENDA" },
  { valor: "venda", rotulo: "Venda", tipoPap: "VENDA" },
  { valor: "churn", rotulo: "Churn" },
  { valor: "bio", rotulo: "Bio" },
  { valor: "mailing", rotulo: "Mailing" },
  { valor: "tentativas", rotulo: "Tentativas WPP" },
];

const ABAS_SET = new Set(ABAS_FUNIL.map((a) => a.valor));

export function abaFunilValida(valor: string | string[] | undefined): AbaFunil {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  if (bruto && ABAS_SET.has(bruto as AbaFunil)) return bruto as AbaFunil;
  return "interesse";
}

export function tipoPapDaAba(aba: AbaFunil): string | undefined {
  return ABAS_FUNIL.find((a) => a.valor === aba)?.tipoPap;
}

export type PedidoHistoricoPap = {
  id: number;
  numero_pedido: string;
  tipo_venda?: string;
  pdv?: string;
  status?: string;
  data_criacao_pap?: string | null;
  capturado_em?: string;
  cliente_nome?: string | null;
  cpf_cnpj?: string | null;
  telefone?: string | null;
  elegivel_wpp?: boolean;
};

export type TentativaFunilWpp = {
  id: number;
  telefone: string;
  status: string;
  etapa_codigo_atual?: string;
  funil_estagio_max?: string;
  protocolo_pap?: string;
  iniciado_em?: string;
  finalizado_em?: string | null;
  mensagem_erro?: string;
};

export type MailingLoteResumo = {
  id: number;
  nome: string;
  tipo_layout?: string;
  status: string;
  total_contatos?: number;
  total_validos?: number;
  total_enviados?: number;
  total_falhas?: number;
  criado_em?: string;
};

export type ConfigDisparoFunil = {
  aba?: string;
  ativo?: boolean;
  limite_diario?: number;
  limite_por_ciclo?: number;
  hora_inicio?: string;
  hora_fim?: string;
};

const DATA = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function formatarDataHora(valor: string | null | undefined) {
  if (!valor) return "—";
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? valor : DATA.format(data);
}
