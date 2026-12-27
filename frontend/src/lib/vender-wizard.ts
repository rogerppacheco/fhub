export const ETAPAS_VENDA = [
  "Endereço e viabilidade",
  "Plano e pagamento",
  "Confirmação do cliente",
  "Abertura no PAP",
] as const;

export type StatusRascunho =
  | "RASCUNHO"
  | "AGUARDANDO_CONFIRMACAO"
  | "CONFIRMADO"
  | "PRONTO_ENVIO"
  | "ENFILEIRADO"
  | "EM_EXECUCAO"
  | "AGUARDANDO_MFA"
  | "CONCLUIDO"
  | "ERRO"
  | "CANCELADO";

const TERMINAIS = new Set(["CONCLUIDO", "ERRO", "CANCELADO", "RECUSADO", "EXPIRADO", "REVISAO_MANUAL"]);

export function cepValido(cep: string): boolean {
  return cep.replace(/\D/g, "").length === 8;
}

export function etapa1Valida(cep: string, numero: string): boolean {
  return cepValido(cep) && numero.trim().length > 0;
}

export function etapa2Valida(planoId: string, formaId: string): boolean {
  return Boolean(planoId && formaId);
}

export function etapa3Valida(nome: string, cpf: string, telefone: string): boolean {
  return nome.trim().length >= 2 && cpf.replace(/\D/g, "").length === 11 && telefone.replace(/\D/g, "").length >= 10;
}

export function podeAvancar(etapa: number, dados: { cep: string; numero: string; planoId: string; formaId: string; nome: string; cpf: string; telefone: string }): boolean {
  if (etapa === 1) return etapa1Valida(dados.cep, dados.numero);
  if (etapa === 2) return etapa2Valida(dados.planoId, dados.formaId);
  if (etapa === 3) return etapa3Valida(dados.nome, dados.cpf, dados.telefone);
  return false;
}

export function etapa4Habilitada(statusConfirmacao: string, flagAtiva: boolean): boolean {
  return flagAtiva && statusConfirmacao === "CONFIRMADO";
}

export function pollingDeveContinuar(status: string, pausado: boolean): boolean {
  if (pausado) return false;
  return !TERMINAIS.has(status);
}

export function mostrarBannerMfa(status: string, etapaPap?: string): boolean {
  return status === "AGUARDANDO_MFA" || etapaPap === "AGUARDANDO_MFA";
}

export function permiteRetryCego(status: string, etapaPap?: string): boolean {
  return status !== "REVISAO_MANUAL" && etapaPap !== "REVISAO_MANUAL" && status !== "ERRO";
}

export function novaChaveIdempotencia(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID().replaceAll("-", "");
  }
  return `web${Date.now()}`;
}
