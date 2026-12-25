export const PROVEDORES_TELEFONIA = [
  { valor: "desativado", rotulo: "Desativado" },
  { valor: "twilio", rotulo: "Twilio (WebRTC no navegador)" },
  { valor: "zenvia", rotulo: "Zenvia Voice (Click-to-Call)" },
  { valor: "sonax", rotulo: "Sonax (Click-to-Call)" },
] as const;

export const EDGES_TWILIO = [
  "sao-paulo",
  "ashburn",
  "umatilla",
  "dublin",
  "frankfurt",
  "singapore",
  "tokyo",
  "sydney",
  "roaming",
] as const;

export type AbaModalEmpresa = "dados" | "telefonia";

export type EstadoModalEmpresa<T> = {
  aba: AbaModalEmpresa;
  dados: T;
};

export type FormTelefonia = {
  provedor: string;
  ativo: boolean;
  modo_conta: "fhub_gerenciado" | "byoc";
  permitir_cliente_editar: boolean;
  provedores_permitidos: string[];
  caller_id_e164: string;
  twilio_account_sid: string;
  twilio_api_key_sid: string;
  twilio_twiml_app_sid: string;
  twilio_edge: string;
  twilio_dual_channel: boolean;
  twilio_apagar_apos_r2: boolean;
  twilio_auth_token: string;
  twilio_api_key_secret: string;
  zenvia_access_token: string;
  sonax_token: string;
};

export type ConfigTelefoniaHibrida = {
  empresa_id?: number;
  provedor?: string;
  ativo?: boolean;
  modo_conta?: string;
  permitir_cliente_editar?: boolean;
  provedores_permitidos?: string[];
  caller_id_e164?: string;
  twilio_account_sid?: string;
  twilio_api_key_sid?: string;
  twilio_twiml_app_sid?: string;
  twilio_edge?: string;
  twilio_dual_channel?: boolean;
  twilio_apagar_apos_r2?: boolean;
  has_auth_token?: boolean;
  has_api_key_secret?: boolean;
  has_zenvia_access_token?: boolean;
  has_sonax_token?: boolean;
  fernet_key_configurada?: boolean;
  ultimo_teste_ok_em?: string | null;
  ultimo_teste_status?: string;
  chamadas_ativas_count?: number;
  auditoria?: Array<{
    id: number;
    origem: string;
    criado_em: string | null;
    alteracoes?: Record<string, unknown>;
  }>;
};

export function trocarAbaModal<T>(estado: EstadoModalEmpresa<T>, aba: AbaModalEmpresa): EstadoModalEmpresa<T> {
  return { ...estado, aba };
}

export function formTelefoniaDeConfig(cfg: ConfigTelefoniaHibrida | null): FormTelefonia {
  return {
    provedor: cfg?.provedor || "desativado",
    ativo: Boolean(cfg?.ativo),
    modo_conta: cfg?.modo_conta === "byoc" ? "byoc" : "fhub_gerenciado",
    permitir_cliente_editar: Boolean(cfg?.permitir_cliente_editar),
    provedores_permitidos: cfg?.provedores_permitidos?.length
      ? [...cfg.provedores_permitidos]
      : ["desativado"],
    caller_id_e164: cfg?.caller_id_e164 || "",
    twilio_account_sid: cfg?.twilio_account_sid || "",
    twilio_api_key_sid: cfg?.twilio_api_key_sid || "",
    twilio_twiml_app_sid: cfg?.twilio_twiml_app_sid || "",
    twilio_edge: cfg?.twilio_edge || "sao-paulo",
    twilio_dual_channel: cfg?.twilio_dual_channel !== false,
    twilio_apagar_apos_r2: Boolean(cfg?.twilio_apagar_apos_r2),
    twilio_auth_token: "",
    twilio_api_key_secret: "",
    zenvia_access_token: "",
    sonax_token: "",
  };
}

export function camposDoProvedor(provedor: string): "twilio" | "zenvia" | "sonax" | "desativado" {
  if (provedor === "twilio" || provedor === "zenvia" || provedor === "sonax") return provedor;
  return "desativado";
}

export function montarPayloadTelefonia(
  form: FormTelefonia,
  opcoes: { governanca: boolean; confirmarTroca?: boolean },
): Record<string, unknown> {
  const corpo: Record<string, unknown> = {
    provedor: form.provedor,
    ativo: form.ativo,
    caller_id_e164: form.caller_id_e164,
  };
  if (opcoes.governanca) {
    corpo.modo_conta = form.modo_conta;
    corpo.permitir_cliente_editar = form.modo_conta === "byoc" ? form.permitir_cliente_editar : false;
    corpo.provedores_permitidos = form.provedores_permitidos;
  }
  if (form.provedor === "twilio") {
    corpo.twilio_account_sid = form.twilio_account_sid;
    corpo.twilio_api_key_sid = form.twilio_api_key_sid;
    corpo.twilio_twiml_app_sid = form.twilio_twiml_app_sid;
    corpo.twilio_edge = form.twilio_edge;
    corpo.twilio_dual_channel = form.twilio_dual_channel;
    corpo.twilio_apagar_apos_r2 = form.twilio_apagar_apos_r2;
    if (form.twilio_auth_token) corpo.twilio_auth_token = form.twilio_auth_token;
    if (form.twilio_api_key_secret) corpo.twilio_api_key_secret = form.twilio_api_key_secret;
  }
  if (form.provedor === "zenvia" && form.zenvia_access_token) {
    corpo.zenvia_access_token = form.zenvia_access_token;
  }
  if (form.provedor === "sonax" && form.sonax_token) {
    corpo.sonax_token = form.sonax_token;
  }
  if (opcoes.confirmarTroca) corpo.confirmar_troca_com_chamada_ativa = true;
  return corpo;
}

export function conflitoChamadaAtiva(status: number, dados: unknown): number | null {
  if (status !== 409 || !dados || typeof dados !== "object") return null;
  const count = (dados as { chamadas_ativas_count?: unknown }).chamadas_ativas_count;
  return typeof count === "number" ? count : 0;
}

export function rotuloModoConta(modo: string | undefined): string {
  return modo === "byoc" ? "BYOC" : "Gerenciada pelo Fhub";
}
