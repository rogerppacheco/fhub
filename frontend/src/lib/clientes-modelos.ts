/** Tipos da base de clientes da empresa. */

export type Cliente = {
  id: number;
  cpf_cnpj: string;
  nome_razao_social: string;
  email: string | null;
  vendas_count?: number;
  telefone1?: string;
  telefone2?: string;
  nome_mae?: string;
  data_nascimento?: string | null;
  classificacao_mei?: string | null;
  classificacao_mei_descricao?: string | null;
};

export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";
