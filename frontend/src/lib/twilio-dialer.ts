export type StatusDiscadorTwilio =
  | "ocioso"
  | "conectando"
  | "chamando"
  | "em_chamada"
  | "encerrada"
  | "erro";

export const EDGES_TWILIO_PERMITIDOS = [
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

export type OpcoesLigacaoContrato = {
  voice_provider?: string;
  provider?: string;
  suporta_webrtc?: boolean;
  sonax_ramais?: Array<number | string>;
  zenvia_source_numbers?: string[];
};

export function provedorDasOpcoes(opcoes: OpcoesLigacaoContrato | null | undefined): string {
  return String(opcoes?.provider || opcoes?.voice_provider || "sonax").toLowerCase();
}

export function edgeTwilioPermitido(edge: string | undefined): string {
  const valor = String(edge || "sao-paulo").trim().toLowerCase();
  return (EDGES_TWILIO_PERMITIDOS as readonly string[]).includes(valor) ? valor : "sao-paulo";
}

export function rotuloStatusDiscador(status: StatusDiscadorTwilio): string {
  switch (status) {
    case "conectando":
      return "Conectando";
    case "chamando":
      return "Chamando";
    case "em_chamada":
      return "Em chamada";
    case "encerrada":
      return "Encerrada";
    case "erro":
      return "Erro";
    default:
      return "Pronto";
  }
}

export function mensagemErroTwilio(erro: unknown): string {
  const bruto =
    erro instanceof Error
      ? `${erro.name} ${erro.message}`
      : typeof erro === "object" && erro && "message" in erro
        ? String((erro as { message?: string }).message || "")
        : String(erro || "");
  const texto = bruto.toLowerCase();
  if (texto.includes("notallowed") || texto.includes("permission") || texto.includes("31401")) {
    return "Permissão de microfone negada. Autorize o microfone no navegador e tente de novo.";
  }
  if (texto.includes("31402") || texto.includes("acquisition")) {
    return "Não foi possível acessar o microfone. Verifique o dispositivo e tente novamente.";
  }
  if (
    texto.includes("unverified") ||
    texto.includes("21219") ||
    texto.includes("not yet verified") ||
    texto.includes("trial")
  ) {
    return "Número não verificado. Em conta Trial, cadastre o destino como Verified Caller ID no Console Twilio.";
  }
  if (texto.includes("31005") || texto.includes("connection")) {
    return "Falha de conexão com a Twilio. Confira a rede e tente novamente.";
  }
  if (texto.includes("jwt") || texto.includes("token") || texto.includes("20101")) {
    return "Não foi possível autenticar o discador. Atualize a página e tente novamente.";
  }
  return "Não foi possível completar a ligação. Tente novamente.";
}

export function formatarCronometro(segundos: number): string {
  const s = Math.max(0, Math.floor(segundos));
  const mm = String(Math.floor(s / 60)).padStart(2, "0");
  const ss = String(s % 60).padStart(2, "0");
  return `${mm}:${ss}`;
}
