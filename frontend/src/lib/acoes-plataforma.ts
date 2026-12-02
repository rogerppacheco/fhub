"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import {
  SLUG_MAXIMO,
  STATUS_DA_ASSINATURA,
  type AcessoInicial,
  type EstadoDaPlataforma,
} from "./plataforma-modelos";
import { COOKIE_ACESSO } from "./tokens";

/*
 * Gravações da gestão da plataforma (empresas e assinaturas). Qualquer usuário
 * autenticado consegue chamar estas ações; quem decide se ele pode é a API, que
 * só atende a Diretoria Fhub.
 */

const ERRO_DE_COMUNICACAO =
  "Não foi possível falar com o servidor agora. Tente novamente em instantes.";
const ERRO_INESPERADO = "Não foi possível concluir. Atualize a página e tente novamente.";

const SLUG_VALIDO = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATA_VALIDA = /^\d{4}-\d{2}-\d{2}$/;
const ID_VALIDO = /^[1-9]\d*$/;

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

function statusConhecido(status: string) {
  return STATUS_DA_ASSINATURA.some((item) => item.valor === status);
}

async function tokenDeAcesso() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

/** Traduz a recusa da API para o formulário: erros por campo e erro geral. */
function falha(
  resposta: RespostaDaApi<unknown>,
  campos: string[],
): Pick<EstadoDaPlataforma, "erro" | "erros"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 403) {
    return { erro: "Apenas a Diretoria Fhub pode gerenciar as empresas." };
  }
  if (resposta.status === 404) {
    return { erro: "Esta empresa não existe mais. Atualize a página." };
  }
  if (resposta.status !== 400) return { erro: ERRO_DE_COMUNICACAO };

  const erros: Record<string, string> = {};
  let geral: string | undefined;
  const { dados } = resposta;
  if (typeof dados === "object" && dados !== null && !Array.isArray(dados)) {
    for (const [campo, valor] of Object.entries(dados)) {
      const mensagem = mensagemDeErro(valor);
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

function acessoDaResposta(dados: unknown): AcessoInicial | null {
  const acesso = (dados as { acesso_inicial?: Partial<AcessoInicial> } | null)?.acesso_inicial;
  if (typeof acesso?.username !== "string" || typeof acesso?.senha !== "string") return null;
  return { username: acesso.username, senha: acesso.senha };
}

export async function criarEmpresa(
  _anterior: EstadoDaPlataforma,
  formulario: FormData,
): Promise<EstadoDaPlataforma> {
  const valores = {
    nome: texto(formulario, "nome"),
    slug: texto(formulario, "slug"),
    cnpj: texto(formulario, "cnpj"),
    assinatura_status: texto(formulario, "assinatura_status"),
  };
  const erros: Record<string, string> = {};

  if (!valores.nome) erros.nome = "Informe o nome da empresa.";
  if (valores.slug.length < 2 || valores.slug.length > SLUG_MAXIMO || !SLUG_VALIDO.test(valores.slug)) {
    erros.slug = "Use de 2 a 50 letras minúsculas, números e hifens, sem espaços nem acentos.";
  }
  if (!statusConhecido(valores.assinatura_status)) {
    erros.assinatura_status = "Escolha a situação da assinatura.";
  }
  if (Object.keys(erros).length > 0) return { erros, valores };

  const resposta = await chamarApi("/api/plataforma/empresas/", {
    metodo: "POST",
    corpo: valores,
    token: await tokenDeAcesso(),
  });
  if (!resposta.ok) return { ...falha(resposta, Object.keys(valores)), valores };

  refresh();
  const acesso = acessoDaResposta(resposta.dados);
  // A empresa foi criada; sem o acesso na resposta, a tela orienta a gerar outro.
  return acesso ? { ok: true, acesso, empresa: valores.nome } : { ok: true };
}

/** Altera campos de uma empresa (PATCH) e atualiza a tela. */
async function alterar(
  slug: string,
  corpo: Record<string, unknown>,
  valores: Record<string, string>,
): Promise<EstadoDaPlataforma> {
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO, valores };

  const resposta = await chamarApi(`/api/plataforma/empresas/${slug}/`, {
    metodo: "PATCH",
    corpo,
    token: await tokenDeAcesso(),
  });
  if (!resposta.ok) return { ...falha(resposta, Object.keys(valores)), valores };

  refresh();
  return { ok: true };
}

export async function salvarDadosDaEmpresa(
  _anterior: EstadoDaPlataforma,
  formulario: FormData,
): Promise<EstadoDaPlataforma> {
  const valores = { nome: texto(formulario, "nome"), cnpj: texto(formulario, "cnpj") };
  if (!valores.nome) return { erros: { nome: "Informe o nome da empresa." }, valores };
  return alterar(texto(formulario, "slug"), valores, valores);
}

export async function salvarAssinatura(
  _anterior: EstadoDaPlataforma,
  formulario: FormData,
): Promise<EstadoDaPlataforma> {
  const valores = {
    assinatura_plano: texto(formulario, "assinatura_plano"),
    assinatura_status: texto(formulario, "assinatura_status"),
    assinatura_vencimento: texto(formulario, "assinatura_vencimento"),
  };
  const erros: Record<string, string> = {};

  if (!ID_VALIDO.test(valores.assinatura_plano)) erros.assinatura_plano = "Escolha o plano.";
  if (!statusConhecido(valores.assinatura_status)) {
    erros.assinatura_status = "Escolha a situação da assinatura.";
  }
  if (!DATA_VALIDA.test(valores.assinatura_vencimento)) {
    erros.assinatura_vencimento = "Informe a data de vencimento.";
  }
  if (Object.keys(erros).length > 0) return { erros, valores };

  return alterar(
    texto(formulario, "slug"),
    { ...valores, assinatura_plano: Number(valores.assinatura_plano) },
    valores,
  );
}

/** Resultado das ações disparadas pelo menu de cada empresa. */
type ResultadoDaAcao = { erro?: string; acesso?: AcessoInicial };

function erroDaAcao(resposta: RespostaDaApi<unknown>): ResultadoDaAcao {
  const { erro, erros } = falha(resposta, []);
  return { erro: erro ?? Object.values(erros ?? {})[0] ?? ERRO_INESPERADO };
}

/** Inativa ou reativa uma empresa. Inativa, ninguém entra nela — nem a Diretoria. */
export async function definirEmpresaAtiva(slug: string, ativo: boolean): Promise<ResultadoDaAcao> {
  // Os argumentos vêm do navegador: nada garante os tipos declarados.
  if (typeof slug !== "string" || !SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };

  const resposta = await chamarApi(`/api/plataforma/empresas/${slug}/`, {
    metodo: "PATCH",
    corpo: { ativo: Boolean(ativo) },
    token: await tokenDeAcesso(),
  });
  if (!resposta.ok) return erroDaAcao(resposta);

  refresh();
  return {};
}

/** Gera outra senha temporária para o gestor que ainda não definiu a própria. */
export async function renovarAcessoInicial(slug: string): Promise<ResultadoDaAcao> {
  if (typeof slug !== "string" || !SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };

  const resposta = await chamarApi(`/api/plataforma/empresas/${slug}/acesso-inicial/`, {
    metodo: "POST",
    token: await tokenDeAcesso(),
  });
  if (!resposta.ok) return erroDaAcao(resposta);

  const acesso = acessoDaResposta(resposta.dados);
  return acesso ? { acesso } : { erro: ERRO_INESPERADO };
}
