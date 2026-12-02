"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";
import type { EstadoDoUsuario } from "./usuarios-modelos";

const ERRO_DE_COMUNICACAO =
  "Não foi possível falar com o servidor agora. Tente novamente em instantes.";
const ERRO_INESPERADO = "Não foi possível concluir. Atualize a página e tente novamente.";

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;
const ID_VALIDO = /^[1-9]\d*$/;

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

function falha(
  resposta: RespostaDaApi<unknown>,
  campos: string[],
): Pick<EstadoDoUsuario, "erro" | "erros"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "A assinatura desta empresa não está ativa. As alterações estão bloqueadas." };
  }
  if (resposta.status === 403) {
    return { erro: "Você não tem permissão para gerenciar usuários nesta empresa." };
  }
  if (resposta.status === 404) {
    return { erro: "Este usuário não existe mais. Atualize a página." };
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

export async function salvarUsuario(
  _anterior: EstadoDoUsuario,
  formulario: FormData,
): Promise<EstadoDoUsuario> {
  const valores = {
    username: texto(formulario, "username"),
    first_name: texto(formulario, "first_name"),
    last_name: texto(formulario, "last_name"),
    email: texto(formulario, "email"),
    password: texto(formulario, "password"),
    is_active: texto(formulario, "is_active") === "1" ? "1" : "0",
  };
  const slug = texto(formulario, "slug");
  const id = texto(formulario, "id");
  if (!SLUG_VALIDO.test(slug) || (id !== "" && !ID_VALIDO.test(id))) {
    return { erro: ERRO_INESPERADO, valores };
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const corpo: Record<string, unknown> = {
    username: valores.username,
    first_name: valores.first_name,
    last_name: valores.last_name,
    email: valores.email,
    is_active: valores.is_active === "1",
  };
  if (!id) {
    if (!valores.password) {
      return {
        erro: undefined,
        erros: { password: "Informe uma senha inicial." },
        valores,
      };
    }
    corpo.password = valores.password;
  } else if (valores.password) {
    corpo.password = valores.password;
  }

  const resposta = await chamarApi(`/api/usuarios/${id ? `${id}/` : ""}`, {
    metodo: id ? "PATCH" : "POST",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return { ...falha(resposta, Object.keys(valores)), valores };

  refresh();
  return { ok: true };
}
