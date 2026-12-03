"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import {
  COR_PADRAO_DO_STATUS,
  ESTADOS_DE_STATUS,
  SEGMENTOS,
  TIPOS_DE_STATUS,
  type EstadoDoCadastro,
} from "./cadastros-modelos";
import { COOKIE_ACESSO } from "./tokens";

/*
 * Gravações dos cadastros da empresa (operadoras, planos, formas de pagamento e
 * status). A empresa e o registro chegam do navegador, mas não são confiados:
 * a API confere, a cada chamada, se o usuário do token opera naquela empresa,
 * se pode alterar o cadastro e se o registro é dela.
 */

const ERRO_DE_COMUNICACAO =
  "Não foi possível falar com o servidor agora. Tente novamente em instantes.";
const ERRO_INESPERADO = "Não foi possível concluir. Atualize a página e tente novamente.";

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;
const ID_VALIDO = /^[1-9]\d*$/;
const COR_VALIDA = /^#[0-9a-fA-F]{6}$/;

/** Rotas da API que aceitam ativar e inativar pelo campo `ativo`. */
const RECURSOS_COM_ATIVO = ["operadoras", "planos", "formas-pagamento"];

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

/** "1.234,56", "1234,56" ou "1234.56" como decimal da API; `null` se não for um valor. */
function paraDecimal(valor: string) {
  let numero = valor.replace(/\s|R\$/g, "");
  if (numero.includes(",")) numero = numero.replace(/\./g, "").replace(",", ".");
  return /^\d{1,8}(\.\d{1,2})?$/.test(numero) ? numero : null;
}

/** CNPJ com a pontuação padrão; `null` se não tiver 14 dígitos. */
function formatarCnpj(valor: string) {
  const digitos = valor.replace(/\D/g, "");
  if (digitos.length !== 14) return null;
  return digitos.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, "$1.$2.$3/$4-$5");
}

/** Traduz a recusa da API para o formulário: erros por campo e erro geral. */
function falha(
  resposta: RespostaDaApi<unknown>,
  campos: string[],
): Pick<EstadoDoCadastro, "erro" | "erros"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "A assinatura desta empresa não está ativa. As alterações estão bloqueadas." };
  }
  if (resposta.status === 403) {
    return { erro: "Você não tem permissão para alterar este cadastro." };
  }
  if (resposta.status === 404) {
    return { erro: "Este registro não existe mais. Atualize a página." };
  }
  if (resposta.status !== 400) return { erro: ERRO_DE_COMUNICACAO };

  const erros: Record<string, string> = {};
  let geral: string | undefined;
  const { dados } = resposta;
  if (typeof dados === "object" && dados !== null && !Array.isArray(dados)) {
    for (const [campo, valor] of Object.entries(dados)) {
      // A API acrescenta o id do registro em conflito; não diz nada ao usuário.
      const mensagem = mensagemDeErro(valor)?.replace(/\s*\(id=\d+[^)]*\)/, "");
      if (!mensagem) continue;
      if (campos.includes(campo)) erros[campo] = mensagem;
      else geral ??= mensagem;
    }
  } else {
    geral = mensagemDeErro(dados) ?? undefined;
  }

  if (!geral && Object.keys(erros).length === 0) geral = ERRO_INESPERADO;
  return { erro: geral, erros };
}

/** Cria (sem `id` no formulário) ou altera um registro e atualiza a tela. */
async function gravar(
  formulario: FormData,
  recurso: string,
  corpo: Record<string, unknown>,
  valores: Record<string, string>,
): Promise<EstadoDoCadastro> {
  const slug = texto(formulario, "slug");
  const id = texto(formulario, "id");
  if (!SLUG_VALIDO.test(slug) || (id !== "" && !ID_VALIDO.test(id))) {
    return { erro: ERRO_INESPERADO, valores };
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi(`/api/crm/${recurso}/${id ? `${id}/` : ""}`, {
    metodo: id ? "PATCH" : "POST",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return { ...falha(resposta, Object.keys(valores)), valores };

  refresh();
  return { ok: true };
}

export async function salvarOperadora(
  _anterior: EstadoDoCadastro,
  formulario: FormData,
): Promise<EstadoDoCadastro> {
  const valores = { nome: texto(formulario, "nome"), cnpj: texto(formulario, "cnpj") };
  const erros: Record<string, string> = {};

  if (!valores.nome) erros.nome = "Informe o nome da operadora.";
  const cnpj = valores.cnpj ? formatarCnpj(valores.cnpj) : "";
  if (cnpj === null) erros.cnpj = "O CNPJ precisa ter 14 dígitos.";
  if (Object.keys(erros).length > 0) return { erros, valores };

  return gravar(formulario, "operadoras", { nome: valores.nome, cnpj }, valores);
}

export async function salvarPlano(
  _anterior: EstadoDoCadastro,
  formulario: FormData,
): Promise<EstadoDoCadastro> {
  const valores = {
    nome: texto(formulario, "nome"),
    operadora: texto(formulario, "operadora"),
    segmento: texto(formulario, "segmento"),
    valor: texto(formulario, "valor"),
    valor_cartao: texto(formulario, "valor_cartao"),
    beneficios: texto(formulario, "beneficios"),
  };
  const erros: Record<string, string> = {};

  if (!valores.nome) erros.nome = "Informe o nome do plano.";
  if (!ID_VALIDO.test(valores.operadora)) erros.operadora = "Escolha a operadora.";
  if (!SEGMENTOS.some((segmento) => segmento.valor === valores.segmento)) {
    erros.segmento = "Escolha o segmento.";
  }
  const valor = paraDecimal(valores.valor);
  if (valor === null) erros.valor = "Informe o valor mensal, por exemplo 99,90.";
  const valorCartao = valores.valor_cartao ? paraDecimal(valores.valor_cartao) : "";
  if (valorCartao === null) erros.valor_cartao = "Informe um valor válido, por exemplo 89,90.";
  if (Object.keys(erros).length > 0) return { erros, valores };

  return gravar(
    formulario,
    "planos",
    {
      nome: valores.nome,
      operadora: Number(valores.operadora),
      segmento: valores.segmento,
      valor,
      valor_cartao: valorCartao || null,
      beneficios: valores.beneficios,
    },
    valores,
  );
}

export async function salvarFormaDePagamento(
  _anterior: EstadoDoCadastro,
  formulario: FormData,
): Promise<EstadoDoCadastro> {
  const aplicaDesconto = formulario.get("aplica_desconto") === "on";
  const valores = { nome: texto(formulario, "nome"), aplica_desconto: aplicaDesconto ? "on" : "" };

  if (!valores.nome) {
    return { erros: { nome: "Informe o nome da forma de pagamento." }, valores };
  }
  return gravar(
    formulario,
    "formas-pagamento",
    { nome: valores.nome, aplica_desconto: aplicaDesconto },
    valores,
  );
}

export async function salvarStatus(
  _anterior: EstadoDoCadastro,
  formulario: FormData,
): Promise<EstadoDoCadastro> {
  const valores = {
    nome: texto(formulario, "nome"),
    tipo: texto(formulario, "tipo"),
    estado: texto(formulario, "estado"),
    cor: texto(formulario, "cor"),
  };
  const erros: Record<string, string> = {};

  if (!valores.nome) erros.nome = "Informe o nome do status.";
  if (!TIPOS_DE_STATUS.includes(valores.tipo)) erros.tipo = "Escolha o tipo.";
  if (!COR_VALIDA.test(valores.cor)) erros.cor = "Escolha uma cor.";
  if (Object.keys(erros).length > 0) return { erros, valores };

  const corpo: Record<string, unknown> = {
    nome: valores.nome,
    tipo: valores.tipo,
    cor: valores.cor.toUpperCase(),
  };
  // Um estado que a tela não conhece (cadastro antigo) fica como está: o campo
  // só é enviado quando o usuário escolheu uma das opções oferecidas.
  if (ESTADOS_DE_STATUS.some((estado) => estado.valor === valores.estado)) {
    corpo.estado = valores.estado || null;
  }
  return gravar(formulario, "status", corpo, valores);
}

/** Resultado das ações de linha (ativar, inativar, excluir). */
type ResultadoDaAcao = { erro?: string };

async function alterarRegistro(
  slug: string,
  recurso: string,
  id: number,
  metodo: "PATCH" | "DELETE",
  corpo?: Record<string, unknown>,
): Promise<ResultadoDaAcao> {
  // Os argumentos vêm do navegador: nada garante os tipos declarados.
  if (typeof slug !== "string" || !SLUG_VALIDO.test(slug) || !Number.isSafeInteger(id) || id < 1) {
    return { erro: ERRO_INESPERADO };
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi(`/api/crm/${recurso}/${id}/`, {
    metodo,
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    const { erro, erros } = falha(resposta, []);
    return { erro: erro ?? Object.values(erros ?? {})[0] ?? ERRO_INESPERADO };
  }

  refresh();
  return {};
}

/** Ativa ou inativa uma operadora, um plano ou uma forma de pagamento. */
export async function definirAtivo(
  slug: string,
  recurso: string,
  id: number,
  ativo: boolean,
): Promise<ResultadoDaAcao> {
  if (!RECURSOS_COM_ATIVO.includes(recurso)) return { erro: ERRO_INESPERADO };
  return alterarRegistro(slug, recurso, id, "PATCH", { ativo: Boolean(ativo) });
}

export async function excluirStatus(slug: string, id: number): Promise<ResultadoDaAcao> {
  return alterarRegistro(slug, "status", id, "DELETE");
}

export async function salvarMotivoPendencia(
  _anterior: EstadoDoCadastro,
  formulario: FormData,
): Promise<EstadoDoCadastro> {
  const valores = {
    nome: texto(formulario, "nome"),
    tipo_pendencia: texto(formulario, "tipo_pendencia"),
  };
  if (!valores.nome) return { erros: { nome: "Informe o motivo." }, valores };
  return gravar(
    formulario,
    "motivos-pendencia",
    { nome: valores.nome, tipo_pendencia: valores.tipo_pendencia || null },
    valores,
  );
}

export async function excluirMotivoPendencia(slug: string, id: number): Promise<ResultadoDaAcao> {
  return alterarRegistro(slug, "motivos-pendencia", id, "DELETE");
}

export async function salvarStatusAgendamento(
  _anterior: EstadoDoCadastro,
  formulario: FormData,
): Promise<EstadoDoCadastro> {
  const valores = {
    nome: texto(formulario, "nome"),
    ordem: texto(formulario, "ordem") || "0",
    cor: texto(formulario, "cor") || COR_PADRAO_DO_STATUS,
  };
  const erros: Record<string, string> = {};
  if (!valores.nome) erros.nome = "Informe o nome.";
  if (!COR_VALIDA.test(valores.cor)) erros.cor = "Escolha uma cor.";
  if (Object.keys(erros).length > 0) return { erros, valores };
  return gravar(
    formulario,
    "status-agendamento",
    {
      nome: valores.nome,
      ordem: Number(valores.ordem) || 0,
      cor: valores.cor.toUpperCase(),
      ativo: formulario.get("ativo") === "on" || texto(formulario, "ativo") === "1",
    },
    valores,
  );
}

export async function excluirStatusAgendamento(slug: string, id: number): Promise<ResultadoDaAcao> {
  return alterarRegistro(slug, "status-agendamento", id, "DELETE");
}

export async function salvarEtapaErroAjudaGc(
  _anterior: EstadoDoCadastro,
  formulario: FormData,
): Promise<EstadoDoCadastro> {
  const valores = {
    nome: texto(formulario, "nome"),
    contexto: texto(formulario, "contexto"),
    ordem: texto(formulario, "ordem") || "0",
  };
  const erros: Record<string, string> = {};
  if (!valores.nome) erros.nome = "Informe o nome.";
  if (!["auditoria", "esteira"].includes(valores.contexto)) {
    erros.contexto = "Escolha o contexto.";
  }
  if (Object.keys(erros).length > 0) return { erros, valores };
  return gravar(
    formulario,
    "etapas-erro-ajuda-gc",
    {
      nome: valores.nome,
      contexto: valores.contexto,
      ordem: Number(valores.ordem) || 0,
      ativo: formulario.get("ativo") === "on" || texto(formulario, "ativo") === "1",
    },
    valores,
  );
}

export async function excluirEtapaErroAjudaGc(slug: string, id: number): Promise<ResultadoDaAcao> {
  return alterarRegistro(slug, "etapas-erro-ajuda-gc", id, "DELETE");
}
