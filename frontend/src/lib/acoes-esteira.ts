"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoAcaoEsteira = {
  ok?: boolean;
  erro?: string;
  detalhe?: string;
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
    return { erro: "Você não tem permissão para esta ação na esteira." };
  }
  if (resposta.status === 404) {
    return { erro: "Registro não encontrado." };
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
  const statusAgendamento = texto(formulario, "status_agendamento");
  const dataInstalacao = texto(formulario, "data_instalacao");
  const dataInstalacaoFisica = texto(formulario, "data_instalacao_fisica");
  const antecipou = texto(formulario, "antecipou");

  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: ERRO_INESPERADO };
  }

  const corpo: Record<string, unknown> = {};
  if (statusEsteira) corpo.status_esteira = Number(statusEsteira);
  if (motivoPendencia) corpo.motivo_pendencia = Number(motivoPendencia);
  if (dataAgendamento) corpo.data_agendamento = dataAgendamento;
  if (periodoAgendamento) corpo.periodo_agendamento = periodoAgendamento;
  if (statusAgendamento) corpo.status_agendamento = Number(statusAgendamento);
  if (dataInstalacao) corpo.data_instalacao = dataInstalacao;
  if (dataInstalacaoFisica) corpo.data_instalacao_fisica = dataInstalacaoFisica;
  if (antecipou === "true" || antecipou === "false") corpo.antecipou = antecipou === "true";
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

async function postEsteira(
  slug: string,
  caminho: string,
  corpo?: Record<string, unknown>,
): Promise<EstadoAcaoEsteira> {
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi<{ detail?: string }>(caminho, {
    metodo: "POST",
    corpo: corpo ?? {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  const detalhe =
    typeof resposta.dados === "object" && resposta.dados && "detail" in resposta.dados
      ? String((resposta.dados as { detail?: string }).detail ?? "")
      : "";
  return { ok: true, detalhe: detalhe || undefined };
}

export async function iniciarConsultaStatusPap(
  _a: EstadoAcaoEsteira,
  form: FormData,
): Promise<EstadoAcaoEsteira> {
  return postEsteira(texto(form, "slug"), "/api/crm/esteira/consulta-status-pap/iniciar/");
}

export async function cancelarConsultaStatusPap(
  _a: EstadoAcaoEsteira,
  form: FormData,
): Promise<EstadoAcaoEsteira> {
  return postEsteira(texto(form, "slug"), "/api/crm/esteira/consulta-status-pap/cancelar/");
}

export async function iniciarNioReagendamentoMassa(
  _a: EstadoAcaoEsteira,
  form: FormData,
): Promise<EstadoAcaoEsteira> {
  return postEsteira(texto(form, "slug"), "/api/crm/esteira/nio-reagendamento/iniciar/");
}

export async function cancelarNioReagendamento(
  _a: EstadoAcaoEsteira,
  form: FormData,
): Promise<EstadoAcaoEsteira> {
  return postEsteira(texto(form, "slug"), "/api/crm/esteira/nio-reagendamento/cancelar/");
}

export async function nioReagendamentoUnitario(
  _a: EstadoAcaoEsteira,
  form: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(form, "slug");
  const vendaId = Number(texto(form, "venda_id"));
  if (!Number.isFinite(vendaId) || vendaId <= 0) return { erro: ERRO_INESPERADO };
  return postEsteira(slug, `/api/crm/esteira/nio-reagendamento/${vendaId}/`);
}

export async function enviarPossoAntecipar(
  _a: EstadoAcaoEsteira,
  form: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(form, "slug");
  const vendaId = Number(texto(form, "venda_id"));
  if (!Number.isFinite(vendaId) || vendaId <= 0) return { erro: ERRO_INESPERADO };
  return postEsteira(slug, `/api/crm/esteira/posso-antecipar/${vendaId}/`);
}

export async function enviarPossoReagendar(
  _a: EstadoAcaoEsteira,
  form: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(form, "slug");
  const vendaId = Number(texto(form, "venda_id"));
  if (!Number.isFinite(vendaId) || vendaId <= 0) return { erro: ERRO_INESPERADO };
  return postEsteira(slug, `/api/crm/esteira/posso-reagendar/${vendaId}/`);
}

export async function enviarLembreteInstalacao(
  _a: EstadoAcaoEsteira,
  form: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(form, "slug");
  const data = texto(form, "data");
  const turno = texto(form, "turno");
  const corpo: Record<string, unknown> = {};
  if (data) corpo.data = data;
  if (turno) corpo.turno = turno;
  return postEsteira(slug, "/api/crm/esteira/enviar-lembrete-instalacao/", corpo);
}

export async function salvarConfigEsteira(
  _a: EstadoAcaoEsteira,
  form: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const corpo = {
    whatsapp_backoffice: texto(form, "whatsapp_backoffice"),
    relatorio_pendencia_cliente_ativo: texto(form, "relatorio_pendencia_cliente_ativo") === "on",
    relatorio_pendencia_cliente_horario_1: texto(form, "horario_1") || "12:00",
    relatorio_pendencia_cliente_horario_2: texto(form, "horario_2") || "18:00",
  };
  const resposta = await chamarApi("/api/crm/esteira/config/", {
    metodo: "PUT",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true };
}

export async function enviarRelatorioPendenciaCliente(
  _a: EstadoAcaoEsteira,
  form: FormData,
): Promise<EstadoAcaoEsteira> {
  return postEsteira(texto(form, "slug"), "/api/crm/esteira/relatorio-pendencia-cliente/enviar/");
}

export async function iniciarDebitosNioLote(
  _a: EstadoAcaoEsteira,
  form: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(form, "slug");
  const mes = texto(form, "mes");
  return postEsteira(slug, "/api/crm/esteira/churn-tratamento/debitos-nio/", mes ? { mes } : {});
}
