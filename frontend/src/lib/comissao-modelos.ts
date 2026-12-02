export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

export type LinhaFolhaComissao = {
  vendedor_id?: number;
  vendedor_nome?: string;
  username?: string;
  total_vendas?: number;
  valor_comissao?: number | string;
  valor_liquido?: number | string;
  [chave: string]: unknown;
};

export type FolhaComissao = {
  resultados?: LinhaFolhaComissao[];
  results?: LinhaFolhaComissao[];
  mes?: number;
  ano?: number;
  [chave: string]: unknown;
};
