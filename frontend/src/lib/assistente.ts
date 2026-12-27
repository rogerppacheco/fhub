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
      itens: comandos.filter((item) => item.categoria === categoria && item.codigo !== "MENU"),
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
  if (status === 429) return "Muitas consultas em pouco tempo. Aguarde um instante e tente de novo.";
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
