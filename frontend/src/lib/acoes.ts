"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import {
  DESTINO_PADRAO,
  TAMANHO_MINIMO_DA_SENHA,
  destinoSeguro,
  type EstadoDoFormulario,
} from "./formulario";
import {
  COOKIE_ATIVIDADE,
  idleMs,
  minutosIdle,
} from "./sessao-inatividade";
import { COOKIE_ACESSO, COOKIE_REFRESH, opcoesDoCookie } from "./tokens";

type RespostaDoLogin = {
  token: string;
  refresh: string;
  obriga_troca_senha: boolean;
};

const ERRO_DE_COMUNICACAO =
  "Não foi possível falar com o servidor agora. Tente novamente em instantes.";

export async function entrar(
  _anterior: EstadoDoFormulario,
  formulario: FormData,
): Promise<EstadoDoFormulario> {
  const usuario = String(formulario.get("usuario") ?? "").trim();
  const senha = String(formulario.get("senha") ?? "");
  const valores = { usuario };

  if (!usuario || !senha) {
    return { erro: "Informe o usuário e a senha.", valores };
  }

  const cabecalhos = await headers();
  const ipCliente =
    cabecalhos.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    cabecalhos.get("x-real-ip")?.trim() ||
    undefined;

  const resposta = await chamarApi<RespostaDoLogin>("/api/auth/login/", {
    metodo: "POST",
    corpo: { username: usuario, password: senha },
    ipCliente,
  });

  if (!resposta.ok) {
    if (resposta.status === 429) {
      return {
        erro: "Muitas tentativas de login em sequência. Aguarde 1 minuto e tente novamente.",
        valores,
      };
    }
    // 400/401: credencial errada ou usuário inativo. A mensagem é a mesma para
    // não revelar se o usuário existe.
    const credencialRecusada = resposta.status === 400 || resposta.status === 401;
    return {
      erro: credencialRecusada ? "Usuário ou senha inválidos." : ERRO_DE_COMUNICACAO,
      valores,
    };
  }

  const { token, refresh, obriga_troca_senha: trocaPendente } = resposta.dados;
  const jar = await cookies();
  jar.set(COOKIE_ACESSO, token, opcoesDoCookie(token));
  jar.set(COOKIE_REFRESH, refresh, opcoesDoCookie(refresh));
  const idleSegundos = Math.ceil(idleMs(minutosIdle(process.env.NEXT_PUBLIC_SESSION_IDLE_MINUTES)) / 1000);
  jar.set(COOKIE_ATIVIDADE, String(Date.now()), {
    httpOnly: false,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: idleSegundos,
  });

  redirect(trocaPendente ? "/trocar-senha" : destinoSeguro(formulario.get("proximo")));
}

export async function trocarSenha(
  _anterior: EstadoDoFormulario,
  formulario: FormData,
): Promise<EstadoDoFormulario> {
  const novaSenha = String(formulario.get("nova_senha") ?? "");
  const confirmacao = String(formulario.get("confirmacao_senha") ?? "");

  if (novaSenha.length < TAMANHO_MINIMO_DA_SENHA) {
    return { erro: `A senha precisa ter pelo menos ${TAMANHO_MINIMO_DA_SENHA} caracteres.` };
  }
  if (novaSenha !== confirmacao) {
    return { erro: "As senhas não conferem." };
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi("/api/auth/definir-senha/", {
    metodo: "POST",
    corpo: { nova_senha: novaSenha, confirmacao_senha: confirmacao },
    token,
  });

  if (!resposta.ok) {
    // Sessão recusada pela API: /sair apaga os cookies e leva ao login.
    if (resposta.status === 401) redirect("/sair");
    if (resposta.status === 400) {
      return { erro: mensagemDeErro(resposta.dados) ?? "Não foi possível alterar a senha." };
    }
    return { erro: ERRO_DE_COMUNICACAO };
  }

  redirect(DESTINO_PADRAO);
}
