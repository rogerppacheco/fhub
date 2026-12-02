/** Tipos dos usuários da empresa. */

export type UsuarioDaEmpresa = {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  nome_completo?: string;
  email?: string;
  is_active: boolean;
  canal?: string | null;
  cluster?: string | null;
  perfil_nome?: string | null;
  supervisor_nome?: string | null;
};

export type EstadoDoUsuario = {
  ok?: boolean;
  erro?: string;
  erros?: Record<string, string>;
  valores?: Record<string, string>;
};

export const USUARIO_INICIAL: EstadoDoUsuario = {};

export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";
