/** Formato dos dados devolvidos por `GET /api/auth/sessao/` e apoio para exibi-los. */

export type Usuario = {
  id: number;
  username: string;
  nome: string;
  email: string;
  perfil: string | null;
  /** Diretoria Fhub: opera em qualquer empresa. */
  global: boolean;
  /**
   * Administra a empresa (gestor, Diretoria). Serve só para mostrar ou esconder
   * os controles de edição: quem autoriza cada alteração é a API.
   */
  administra_empresa: boolean;
  obriga_troca_senha: boolean;
};

export type Empresa = {
  slug: string;
  nome: string;
  /** Status da assinatura na API de cobrança; `null` = sem assinatura. */
  assinatura_status: string | null;
  /** Falso quando o paywall bloqueia este usuário nesta empresa. */
  acesso_liberado: boolean;
};

export type Sessao = {
  usuario: Usuario;
  empresas: Empresa[];
};

const NOMES_DO_STATUS: Record<string, string> = {
  trial: "Período de teste",
  active: "Ativa",
  pending_payment: "Aguardando pagamento",
  past_due: "Em atraso",
  canceled: "Cancelada",
};

/** Nome legível do status da assinatura. */
export function nomeDoStatus(status: string | null) {
  if (status === null) return "Sem assinatura";
  return NOMES_DO_STATUS[status] ?? status;
}

/** Como o usuário aparece nas telas: a Diretoria não tem perfil de empresa. */
export function papelDoUsuario(usuario: Usuario) {
  if (usuario.global) return "Diretoria Fhub";
  return usuario.perfil ?? "Usuário";
}
