/** Tipos e textos dos cadastros da empresa. Sem dependência de servidor: as telas (cliente) também usam. */

export type Operadora = {
  id: number;
  nome: string;
  cnpj: string | null;
  ativo: boolean;
};

export type Plano = {
  id: number;
  nome: string;
  /** Decimal em texto, como a API devolve ("99.90"). */
  valor: string;
  operadora: number;
  operadora_nome: string;
  beneficios: string | null;
  ativo: boolean;
  segmento: string;
  valor_cartao: string | null;
};

export type FormaDePagamento = {
  id: number;
  nome: string;
  ativo: boolean;
  aplica_desconto: boolean;
};

export type StatusDeVenda = {
  id: number;
  nome: string;
  tipo: string;
  estado: string | null;
  cor: string;
};

export type MotivoPendencia = {
  id: number;
  nome: string;
  tipo_pendencia?: string | null;
  ativo?: boolean;
};

export type StatusAgendamento = {
  id: number;
  nome: string;
  ativo: boolean;
  ordem: number;
  cor: string;
};

export type EtapaErroAjudaGc = {
  id: number;
  contexto: string;
  nome: string;
  ordem: number;
  ativo: boolean;
};

export const CONTEXTOS_ETAPA_ERRO = [
  { valor: "auditoria", rotulo: "Auditoria" },
  { valor: "esteira", rotulo: "Esteira" },
];

export const SEGMENTOS = [
  { valor: "B2C", rotulo: "Residencial (B2C)" },
  { valor: "B2B", rotulo: "Empresarial (B2B)" },
];

export const TIPOS_DE_STATUS = ["Tratamento", "Esteira", "Comissionamento", "Qualidade"];

/** Valores que a API compara ao separar vendas em andamento das encerradas. */
export const ESTADOS_DE_STATUS = [
  { valor: "", rotulo: "Não definido" },
  { valor: "ABERTO", rotulo: "Aberto" },
  { valor: "FECHADO", rotulo: "Fechado" },
];

export const COR_PADRAO_DO_STATUS = "#4F46E5";

/** Estado devolvido pelas Server Actions dos cadastros (`useActionState`). */
export type EstadoDoCadastro = {
  ok?: boolean;
  /** Erro que não pertence a um campo específico. */
  erro?: string;
  /** Erros por nome de campo do formulário. */
  erros?: Record<string, string>;
  /** O que foi digitado, para recolocar nos campos depois de um erro. */
  valores?: Record<string, string>;
};

export const CADASTRO_INICIAL: EstadoDoCadastro = {};

/** Por que uma listagem não pôde ser mostrada. */
export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

const MOEDA = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatarMoeda(valor: string | null) {
  if (valor === null || valor === "") return "—";
  const numero = Number(valor);
  return Number.isFinite(numero) ? MOEDA.format(numero) : valor;
}

/** Decimal da API ("1234.50") no formato que o usuário digita ("1234,50"). */
export function decimalParaCampo(valor: string | null) {
  return valor ? valor.replace(".", ",") : "";
}

/** Texto sem acentos e em minúsculas, para a busca das listas. */
export function semAcentos(texto: string) {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}
