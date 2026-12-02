/**
 * Tipos e textos da gestão da plataforma (Diretoria Fhub): empresas e assinaturas.
 * Sem dependência de servidor: a tela (cliente) também usa.
 */

import type { EstadoDoCadastro } from "./cadastros-modelos";
import { nomeDoStatus } from "./modelos";

export type AssinaturaDaEmpresa = {
  status: string;
  plano: number;
  plano_nome: string;
  max_usuarios: number;
  /** Data no formato da API: "2026-12-31". */
  data_vencimento: string;
};

export type EmpresaDaPlataforma = {
  id: number;
  slug: string;
  nome: string;
  cnpj: string;
  ativo: boolean;
  /** A empresa que opera a plataforma: não pode ser inativada nem bloqueada. */
  matriz: boolean;
  criado_em: string;
  usuarios_ativos: number;
  /** Usuário do gestor que ainda entra com senha temporária; `null` se não há. */
  gestor_pendente: string | null;
  /** `null` quando a empresa ficou sem assinatura (acesso bloqueado). */
  assinatura: AssinaturaDaEmpresa | null;
};

export type PlanoDeAssinatura = {
  id: number;
  nome: string;
  /** Decimal em texto, como a API devolve ("199.90"). */
  preco_mensal: string;
  max_usuarios: number;
  ativo: boolean;
};

/** Usuário e senha temporária do gestor. Só trafega na resposta de quem os gerou. */
export type AcessoInicial = { username: string; senha: string };

/** Status da assinatura, na ordem em que a tela oferece. `libera` = dá acesso à empresa. */
export const STATUS_DA_ASSINATURA = [
  { valor: "trial", libera: true },
  { valor: "active", libera: true },
  { valor: "pending_payment", libera: false },
  { valor: "past_due", libera: false },
  { valor: "canceled", libera: false },
].map((status) => ({ ...status, rotulo: nomeDoStatus(status.valor) }));

/** Status com que a empresa nasce quando ninguém escolhe outro (regra do onboarding). */
export const STATUS_INICIAL_PADRAO = "pending_payment";

export function assinaturaLibera(status: string | null | undefined) {
  return STATUS_DA_ASSINATURA.some((item) => item.valor === status && item.libera);
}

/** Estado das Server Actions da plataforma; `acesso` vem quando uma senha foi gerada. */
export type EstadoDaPlataforma = EstadoDoCadastro & {
  acesso?: AcessoInicial;
  /** Nome da empresa a que o acesso pertence, para a tela que o mostra. */
  empresa?: string;
};

export const SLUG_MAXIMO = 50;

/** Identificador sugerido a partir do nome: "Acme Telecom Ltda." -> "acme-telecom-ltda". */
export function sugerirSlug(nome: string) {
  return nome
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, SLUG_MAXIMO)
    .replace(/-+$/, "");
}

/** "2026-12-31" -> "31/12/2026", sem passar por fuso horário. */
export function formatarData(iso: string) {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : iso;
}
