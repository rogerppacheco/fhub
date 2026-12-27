export type ExigeInput = "cep" | "cpf" | "os" | "texto" | "nenhum";
export type StatusComando = "ativo" | "em_breve";
export type ModoComando = "SYNC" | "ASYNC";

export type ComandoCatalogo = {
  codigo: string;
  titulo: string;
  categoria: string;
  placeholder_input: string;
  exige_input: ExigeInput;
  modo: ModoComando;
  status: StatusComando;
  descricao: string;
};

export type CatalogoAssistente = {
  comandos: ComandoCatalogo[];
  vender_habilitado?: boolean;
  consultas_pap_habilitado?: boolean;
};

export type CardAssistente = {
  titulo?: string;
  resumo?: string;
  colunas?: string[];
  linhas?: string[][];
  badges?: { texto: string; tom?: string }[];
  links?: { rotulo: string; url: string }[];
  aviso?: string;
  texto_copia?: string;
  arquivos?: { id: number; titulo: string }[];
};

export function mensagemDownload(status: number): string {
  if (status === 401) return "Sua sessão expirou. Entre de novo para baixar.";
  if (status === 403) return "Você não tem permissão para baixar este arquivo.";
  if (status === 404) return "Arquivo não encontrado.";
  return "Não foi possível baixar o arquivo agora.";
}

export const TETO_POLLING_MS = 90_000;
export const TETO_POLLING_PAP_MS = 180_000;

export const COMANDOS_PAP = ["CREDITO", "STATUS_ONLINE", "PEDIDO_ONLINE"] as const;

export function comandoPap(codigo: string | undefined): boolean {
  return COMANDOS_PAP.includes((codigo || "") as (typeof COMANDOS_PAP)[number]);
}

export function tetoPollingMs(comando: string | undefined): number {
  return comandoPap(comando) ? TETO_POLLING_PAP_MS : TETO_POLLING_MS;
}

export function segundosAte(iso: string | null | undefined, agora = Date.now()): number {
  if (!iso) return 0;
  const alvo = Date.parse(iso);
  if (Number.isNaN(alvo)) return 0;
  return Math.max(0, Math.ceil((alvo - agora) / 1000));
}

export function novaChaveConsulta(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `consulta-${Date.now()}`;
}

export function mascararCpfDigitado(valor: string): string {
  const digitos = valor.replace(/\D/g, "").slice(0, 14);
  if (digitos.length <= 11) {
    return digitos
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }
  return digitos
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

const INTERVALOS_MS = [2000, 3000, 5000] as const;

export function proximoIntervaloMs(tentativa: number): number {
  if (tentativa <= 0) return INTERVALOS_MS[0];
  if (tentativa === 1) return INTERVALOS_MS[1];
  return INTERVALOS_MS[2];
}

export function agruparComandos(comandos: ComandoCatalogo[]): { categoria: string; itens: ComandoCatalogo[] }[] {
  const ordem = ["Consultas", "Materiais/IA", "Vendas/Operação"];
  return ordem
    .map((categoria) => ({
      categoria,
      itens: comandos.filter(
        (item) =>
          item.categoria === categoria &&
          item.codigo !== "MENU" &&
          item.codigo !== "STATUS_ONLINE" &&
          item.codigo !== "PEDIDO_ONLINE",
      ),
    }))
    .filter((grupo) => grupo.itens.length > 0);
}

export function textoDoAtalho(comando: ComandoCatalogo): { texto: string; placeholder: string } {
  if (comando.status === "em_breve") {
    return { texto: comando.codigo.replaceAll("_", " "), placeholder: comando.placeholder_input };
  }
  if (comando.exige_input === "nenhum") {
    return { texto: comando.codigo.replaceAll("_", " "), placeholder: "Digite um comando ou uma dúvida" };
  }
  const mascara =
    comando.exige_input === "cep"
      ? "CEP"
      : comando.exige_input === "cpf"
        ? "CPF"
        : comando.exige_input === "os"
          ? "O.S."
          : comando.placeholder_input || "busca";
  return {
    texto: `${comando.codigo.replaceAll("_", " ")} `,
    placeholder: mascara,
  };
}

export function mensagemAmigavel(status: number): string {
  if (status === 401) return "Sua sessão expirou. Entre de novo para continuar.";
  if (status === 403) return "Você não tem permissão para esta consulta.";
  if (status === 429) return "Já há consultas ao vivo em andamento. Aguarde alguns segundos.";
  if (status === 0) return "A consulta demorou demais. Tente verificar novamente.";
  return "Não foi possível concluir agora. Tente de novo.";
}

export function urlPermitida(url: string): boolean {
  try {
    const destino = new URL(url);
    return destino.protocol === "https:" && destino.hostname === "app.powerbi.com";
  } catch {
    return false;
  }
}

export function jobEncerrado(status: string | undefined): boolean {
  return status === "CONCLUIDO" || status === "ERRO";
}
