/** Tipos do Funil multi-tenant (histórico PAP + tentativas WPP + mailings). */

export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

export type AbaFunil = "historico" | "tentativas" | "mailings";

export const ABAS_FUNIL: Array<{ valor: AbaFunil; rotulo: string }> = [
  { valor: "historico", rotulo: "Histórico PAP" },
  { valor: "tentativas", rotulo: "Tentativas WPP" },
  { valor: "mailings", rotulo: "Mailings" },
];

export function abaFunilValida(valor: string | string[] | undefined): AbaFunil {
  const bruto = Array.isArray(valor) ? valor[0] : valor;
  if (bruto === "tentativas" || bruto === "mailings") return bruto;
  return "historico";
}

export type PedidoHistoricoPap = {
  id: number;
  numero_pedido: string;
  tipo_venda?: string;
  pdv?: string;
  status?: string;
  data_criacao_pap?: string | null;
  capturado_em?: string;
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
