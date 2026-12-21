/** Formato dos dados devolvidos por `GET /api/auth/sessao/` e apoio para exibi-los. */

export type PlatformRole = "PLATFORM_ADMIN" | "PLATFORM_SUPPORT" | null;

export type Usuario = {
  id: number;
  username: string;
  nome: string;
  email: string;
  perfil: string | null;
  /** Diretoria Fhub / equipe da plataforma: opera em qualquer empresa. */
  global: boolean;
  /** Papel no Control Plane SaaS, separado dos perfis internos do CRM. */
  platform_role?: PlatformRole;
  /**
   * Administra a empresa (gestor, Diretoria). Serve só para mostrar ou esconder
   * os controles de edição: quem autoriza cada alteração é a API.
   */
  administra_empresa: boolean;
  /** Pode abrir a Visão de Equipe em Vendas (gestão, supervisão, backoffice, auditoria). */
  pode_ver_equipe?: boolean;
  /** Perfil Diretoria / Admin autorizado a ver indicadores financeiros (receita, margem). */
  pode_ver_financeiro?: boolean;
  /** Pode visualizar o módulo Funil de Vendas. */
  pode_ver_funil?: boolean;
  obriga_troca_senha: boolean;
};

export type Empresa = {
  slug: string;
  nome: string;
  /** Status da assinatura na API de cobrança; `null` = sem assinatura. */
  assinatura_status: string | null;
  /** Status do tenant (TRIAL, ACTIVE, PAST_DUE, SUSPENDED, CANCELED). */
  tenant_status?: string | null;
  /** Falso quando o paywall bloqueia este usuário nesta empresa. */
  acesso_liberado: boolean;
  /** Mapa de módulos/features habilitados no plano da empresa. */
  features?: Record<string, unknown>;
};

export type ImpersonationInfo = {
  ativo: boolean;
  impersonation_id: string | null;
  empresa_id: number;
  empresa_slug: string;
  empresa_nome: string;
  iniciado_por: string | null;
  papel: PlatformRole;
  expira_em: string | null;
};

export type Sessao = {
  usuario: Usuario;
  impersonation?: ImpersonationInfo | null;
  empresas: Empresa[];
};

const NOMES_DO_STATUS: Record<string, string> = {
  trial: "Período de teste",
  TRIAL: "Período de teste",
  active: "Ativa",
  ACTIVE: "Ativa",
  pending_payment: "Aguardando pagamento",
  past_due: "Em atraso",
  PAST_DUE: "Em atraso",
  suspended: "Suspensa",
  SUSPENDED: "Suspensa",
  canceled: "Cancelada",
  CANCELED: "Cancelada",
};

/** Nome legível do status da assinatura / tenant. */
export function nomeDoStatus(status: string | null | undefined) {
  if (!status) return "Sem assinatura";
  return NOMES_DO_STATUS[status] ?? status;
}

/** Como o usuário aparece nas telas: papéis da plataforma têm prioridade. */
export function papelDoUsuario(usuario: Usuario) {
  if (usuario.platform_role === "PLATFORM_ADMIN") return "Platform Admin";
  if (usuario.platform_role === "PLATFORM_SUPPORT") return "Platform Support";
  if (usuario.global) return "Diretoria Fhub";
  return usuario.perfil ?? "Usuário";
}
