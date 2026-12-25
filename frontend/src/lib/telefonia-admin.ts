import { chamarApi, type RespostaDaApi } from "@/lib/api";

export type TelefoniaConfigPublica = {
  empresa_id?: number;
  provedor?: string;
  ativo?: boolean;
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
};

const CAMPOS_PROIBIDOS = [
  "twilio_auth_token",
  "twilio_api_key_secret",
  "twilio_auth_token_enc",
  "twilio_api_key_secret_enc",
  "zenvia_access_token",
  "sonax_token",
];

export function configTelefoniaSemSegredos(dados: Record<string, unknown>): boolean {
  return CAMPOS_PROIBIDOS.every((chave) => !(chave in dados) || dados[chave] === undefined);
}

export async function obterConfigTelefonia(
  token: string,
  slug: string,
): Promise<RespostaDaApi<TelefoniaConfigPublica>> {
  return chamarApi<TelefoniaConfigPublica>("/api/crm/auditoria/ligacoes/config-telefonia/", {
    token,
    empresa: slug,
  });
}

export async function salvarConfigTelefonia(
  token: string,
  slug: string,
  corpo: Record<string, unknown>,
): Promise<RespostaDaApi<TelefoniaConfigPublica>> {
  return chamarApi<TelefoniaConfigPublica>("/api/crm/auditoria/ligacoes/config-telefonia/", {
    metodo: "PUT",
    token,
    empresa: slug,
    corpo,
  });
}
