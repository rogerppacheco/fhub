"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoAcaoQualidade = {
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

function falha(resposta: RespostaDaApi<unknown>): Pick<EstadoAcaoQualidade, "erro"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) return { erro: "A assinatura desta empresa não está ativa." };
  if (resposta.status === 403) {
    return { erro: mensagemDeErro(resposta.dados) || "Sem permissão em Qualidade." };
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

export async function salvarFocoTratamento(
  _a: EstadoAcaoQualidade,
  form: FormData,
): Promise<EstadoAcaoQualidade> {
  const slug = texto(form, "slug");
  const indicador = texto(form, "indicador") || "FPD";
  const segmento = texto(form, "segmento");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/qualidade/foco-tratamento/", {
    metodo: "PUT",
    corpo: { indicador, segmento },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: `Foco: ${indicador}${segmento ? ` · ${segmento}` : ""}` };
}

export async function sincronizarFaltantes(
  _a: EstadoAcaoQualidade,
  form: FormData,
): Promise<EstadoAcaoQualidade> {
  const slug = texto(form, "slug");
  const mes = texto(form, "mes");
  if (!SLUG_VALIDO.test(slug) || !mes) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/qualidade/sincronizar-faltantes/", {
    metodo: "POST",
    corpo: { mes },
    token,
    empresa: slug,
    tempoLimiteMs: 180_000,
  });
  if (!resposta.ok) return falha(resposta);
  const dados = resposta.dados as { mensagem?: string; criados?: number };
  refresh();
  return {
    ok: true,
    detalhe: dados.mensagem || `Sincronização concluída${dados.criados != null ? ` (${dados.criados})` : ""}.`,
  };
}

export async function atualizarStatusTratamento(
  _a: EstadoAcaoQualidade,
  form: FormData,
): Promise<EstadoAcaoQualidade> {
  const slug = texto(form, "slug");
  const contratoId = Number(texto(form, "contrato_id"));
  const statusId = texto(form, "status_id");
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(contratoId) || contratoId <= 0) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const corpo =
    !statusId || statusId === "sem"
      ? { status_id: null }
      : { status_id: Number(statusId) };
  const resposta = await chamarApi(
    `/api/qualidade/contratos/${contratoId}/status-tratamento/`,
    {
      metodo: "POST",
      corpo,
      token,
      empresa: slug,
    },
  );
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Status de tratamento atualizado." };
}

export type CanalCobrancaQualidade = "whatsapp" | "email";
export type FilaEnvioAtrasadosQualidade = "atrasados" | "atrasados_lt60" | "atrasados_gte60";

const FILAS_ENVIO_ATRASADOS_VALIDAS = new Set<string>([
  "atrasados",
  "atrasados_lt60",
  "atrasados_gte60",
  "lt60",
  "gte60",
]);

export async function enviarCobrancaContrato(
  _a: EstadoAcaoQualidade,
  form: FormData,
): Promise<EstadoAcaoQualidade> {
  const slug = texto(form, "slug");
  const contratoId = Number(texto(form, "contrato_id"));
  const canalBruto = texto(form, "canal").toLowerCase();
  const canal: CanalCobrancaQualidade = canalBruto === "email" ? "email" : "whatsapp";
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(contratoId) || contratoId <= 0) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/qualidade/contratos/${contratoId}/enviar/`, {
    metodo: "POST",
    corpo: { canal },
    token,
    empresa: slug,
    tempoLimiteMs: 120_000,
  });
  if (!resposta.ok) return falha(resposta);
  const dados = resposta.dados as { mensagem?: string };
  refresh();
  return { ok: true, detalhe: dados.mensagem || "Cobrança enviada." };
}

export async function enviarAtrasadosCobranca(
  _a: EstadoAcaoQualidade,
  form: FormData,
): Promise<EstadoAcaoQualidade> {
  const slug = texto(form, "slug");
  const mes = texto(form, "mes");
  const filaInformada = texto(form, "fila").toLowerCase();
  const fila = filaInformada || "atrasados";
  if (!SLUG_VALIDO.test(slug) || !mes) return { erro: ERRO_INESPERADO };
  if (!FILAS_ENVIO_ATRASADOS_VALIDAS.has(fila)) {
    return { erro: "Fila de envio inválida. Use 'atrasados', 'atrasados_lt60' ou 'atrasados_gte60'." };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/qualidade/cobranca/enviar-atrasados/", {
    metodo: "POST",
    corpo: { mes, fila },
    token,
    empresa: slug,
    tempoLimiteMs: 180_000,
  });
  if (!resposta.ok) return falha(resposta);
  const dados = resposta.dados as { mensagem?: string; enviados?: number };
  refresh();
  return {
    ok: true,
    detalhe:
      dados.mensagem ||
      `Envio em massa: ${dados.enviados ?? 0} enviado(s).`,
  };
}
