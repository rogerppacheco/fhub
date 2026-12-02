"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";
import type { EstadoDaVenda } from "./vendas-modelos";

const ERRO_DE_COMUNICACAO =
  "Não foi possível falar com o servidor agora. Tente novamente em instantes.";
const ERRO_INESPERADO = "Não foi possível concluir. Atualize a página e tente novamente.";

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

function falha(
  resposta: RespostaDaApi<unknown>,
  campos: string[],
): Pick<EstadoDaVenda, "erro" | "erros"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "A assinatura desta empresa não está ativa. As alterações estão bloqueadas." };
  }
  if (resposta.status === 403) {
    return { erro: "Você não tem permissão para registrar vendas nesta empresa." };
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

/** Cria uma venda (e o cliente, se ainda não existir) na empresa. */
export async function criarVenda(
  _anterior: EstadoDaVenda,
  formulario: FormData,
): Promise<EstadoDaVenda> {
  const valores = {
    cliente_cpf_cnpj: texto(formulario, "cliente_cpf_cnpj"),
    cliente_nome_razao_social: texto(formulario, "cliente_nome_razao_social"),
    cliente_email: texto(formulario, "cliente_email"),
    telefone1: texto(formulario, "telefone1"),
    telefone2: texto(formulario, "telefone2"),
    plano: texto(formulario, "plano"),
    forma_pagamento: texto(formulario, "forma_pagamento"),
    observacoes: texto(formulario, "observacoes"),
  };
  const slug = texto(formulario, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO, valores };

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const corpo: Record<string, unknown> = {
    cliente_cpf_cnpj: valores.cliente_cpf_cnpj,
    cliente_nome_razao_social: valores.cliente_nome_razao_social,
    cliente_email: valores.cliente_email,
    telefone1: valores.telefone1,
    telefone2: valores.telefone2,
    forma_entrada: "APP",
  };
  if (valores.plano) corpo.plano = Number(valores.plano);
  if (valores.forma_pagamento) corpo.forma_pagamento = Number(valores.forma_pagamento);
  if (valores.observacoes) corpo.observacoes = valores.observacoes;

  const resposta = await chamarApi<{ id: number }>("/api/crm/vendas/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    return {
      ...falha(resposta, Object.keys(valores)),
      valores,
    };
  }

  refresh();
  return { ok: true, id: resposta.dados.id };
}
