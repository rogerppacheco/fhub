"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoAcaoEsteira = {
  ok?: boolean;
  erro?: string;
};

const ERRO_DE_COMUNICACAO =
  "Não foi possível falar com o servidor agora. Tente novamente em instantes.";
const ERRO_INESPERADO = "Não foi possível concluir. Atualize a página e tente novamente.";
const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

function falha(resposta: RespostaDaApi<unknown>): Pick<EstadoAcaoEsteira, "erro"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "A assinatura desta empresa não está ativa. As alterações estão bloqueadas." };
  }
  if (resposta.status === 403) {
    return { erro: "Você não tem permissão para alterar a esteira nesta empresa." };
  }
  if (resposta.status === 404) {
    return { erro: "Venda não encontrada." };
  }
  if (resposta.status === 400) {
    return { erro: mensagemDeErro(resposta.dados) || ERRO_INESPERADO };
  }
  return { erro: mensagemDeErro(resposta.dados) || ERRO_DE_COMUNICACAO };
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

/** Atualiza status da esteira (e opcionalmente motivo/agendamento) na venda. */
export async function atualizarStatusEsteira(
  _anterior: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  const statusEsteira = texto(formulario, "status_esteira");
  const motivoPendencia = texto(formulario, "motivo_pendencia");
  const dataAgendamento = texto(formulario, "data_agendamento");
  const periodoAgendamento = texto(formulario, "periodo_agendamento");

  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: ERRO_INESPERADO };
  }

  const corpo: Record<string, unknown> = {};
  if (statusEsteira) corpo.status_esteira = Number(statusEsteira);
  if (motivoPendencia) corpo.motivo_pendencia = Number(motivoPendencia);
  if (dataAgendamento) corpo.data_agendamento = dataAgendamento;
  if (periodoAgendamento) corpo.periodo_agendamento = periodoAgendamento;
  if (Object.keys(corpo).length === 0) return { erro: "Informe ao menos um campo para atualizar." };

  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/vendas/${vendaId}/`, {
    metodo: "PATCH",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true };
}
