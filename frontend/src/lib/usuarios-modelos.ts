/** Tipos dos usuários da empresa. */

export type UsuarioDaEmpresa = {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  nome_completo?: string;
  email?: string;
  cpf?: string | null;
  is_active: boolean;
  is_staff?: boolean;
  canal?: string | null;
  cluster?: string | null;
  perfil?: number | { id: number; nome?: string } | null;
  perfil_nome?: string | null;
  perfil_detalhe?: { id: number; nome?: string } | null;
  supervisor?: number | { id: number } | null;
  supervisor_nome?: string | null;
  groups?: number[];
  groups_detalhe?: Array<{ id: number; name: string }>;
  chave_pix?: string | null;
  nome_da_conta?: string | null;
  valor_almoco?: string | number | null;
  valor_passagem?: string | number | null;
  valor_ajuda_custo_mensal?: string | number | null;
  meta_comissao?: number | null;
  desconto_boleto?: string | number | null;
  desconto_inclusao_viabilidade?: string | number | null;
  desconto_instalacao_antecipada?: string | number | null;
  desconto_inss_fixo?: string | number | null;
  adiantamento_cnpj?: string | number | null;
  recebe_adiantamento_cnpj?: boolean;
  recebe_adiantamento_sabado?: boolean;
  matricula_pap?: string | null;
  senha_pap_preenchida?: boolean;
  brpronto_login?: string | null;
  brpronto_dominio?: string | null;
  brpronto_senha_preenchida?: boolean;
  tel_whatsapp?: string | null;
  tel_whatsapp_2?: string | null;
  tel_whatsapp_3?: string | null;
  participa_controle_presenca?: boolean;
  vendedor_solo?: boolean;
  recebe_selfie_presenca?: boolean;
  autorizar_venda_sem_auditoria?: boolean;
  autorizar_venda_automatica?: boolean;
  autorizar_analise_credito_wpp?: boolean;
  autorizar_inclusao_wpp?: boolean;
  autorizado_chamar_no_bot?: boolean;
  login_pap_disponivel_para_automacao?: boolean;
  pap_automacao_vender?: boolean;
  pap_automacao_credito?: boolean;
  pap_automacao_pedido?: boolean;
  pap_automacao_status?: boolean;
  autorizar_historico_pap?: boolean;
  pode_gestao_acessos?: boolean;
  pode_importar_nio_terceiros?: boolean;
  brpronto_disponivel_para_automacao?: boolean;
  autorizar_consulta_bio_wpp?: boolean;
  obriga_troca_senha?: boolean;
  operadoras_permitidas?: number[];
};

export type EstadoDoUsuario = {
  ok?: boolean;
  erro?: string;
  erros?: Record<string, string>;
  valores?: Record<string, string>;
};

export const USUARIO_INICIAL: EstadoDoUsuario = {};

export type MotivoDaFalha = "sem_permissao" | "assinatura" | "indisponivel";

export type OpcaoSimples = { id: number; nome: string };
