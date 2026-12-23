/** Tipos e formatadores visuais da base de clientes da empresa. */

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

export function somenteDigitos(valor: string | null | undefined): string {
  return String(valor ?? "").replace(/\D/g, "");
}

/** Formatação visual de CPF (11 dígitos) e CNPJ (14 dígitos) sem alterar o dado original. */
export function formatarCpfCnpj(valor: string | null | undefined): string {
  const bruto = String(valor ?? "").trim();
  if (!bruto) return "—";
  const d = somenteDigitos(bruto);
  if (d.length === 11) {
    return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  }
  if (d.length === 14) {
    return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  }
  return bruto;
}

/** Formatação visual de telefone brasileiro (10 ou 11 dígitos, com ou sem DDI 55). */
export function formatarTelefone(valor: string | null | undefined): string {
  const bruto = String(valor ?? "").trim();
  if (!bruto) return "—";
  let d = somenteDigitos(bruto);
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) {
    d = d.slice(2);
  }
  if (d.length === 11) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  }
  if (d.length === 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  }
  return bruto;
}

/** Retorna telefone normalizado para a rota interna de WhatsApp quando válido. */
export function telefoneParaWhatsapp(valor: string | null | undefined): string | null {
  const d = somenteDigitos(valor);
  if (d.length === 10 || d.length === 11) return `55${d}`;
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) return d;
  return null;
}
