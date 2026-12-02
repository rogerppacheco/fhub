"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import type { EstadoAcaoAuditoria } from "./auditoria-modelos";
import { COOKIE_ACESSO } from "./tokens";

const ERRO_DE_COMUNICACAO =
  "Não foi possível falar com o servidor agora. Tente novamente em instantes.";
const ERRO_INESPERADO = "Não foi possível concluir. Atualize a página e tente novamente.";
const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

function falha(resposta: RespostaDaApi<unknown>): Pick<EstadoAcaoAuditoria, "erro"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "A assinatura desta empresa não está ativa. As alterações estão bloqueadas." };
  }
  if (resposta.status === 403) {
    return { erro: "Você não tem permissão para auditar vendas nesta empresa." };
  }
  if (resposta.status === 409) {
    return { erro: mensagemDeErro(resposta.dados) || "Esta venda já está sendo auditada por outra pessoa." };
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

export async function alocarAuditoria(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/vendas/${vendaId}/alocar-auditoria/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true };
}

export async function liberarAuditoria(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/vendas/${vendaId}/liberar-auditoria/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true };
}

export async function finalizarAuditoria(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  const status = texto(formulario, "status");
  const observacoes = texto(formulario, "observacoes");
  const ordemServico = texto(formulario, "ordem_servico");
  const valores = { status, observacoes, ordem_servico: ordemServico };

  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0 || !status) {
    return { erro: ERRO_INESPERADO, valores };
  }
  if (status.toUpperCase() === "CADASTRADA" && !ordemServico) {
    return { erro: "Informe a O.S. para cadastrar a venda.", valores };
  }

  const token = await tokenOuSair();
  const corpo: Record<string, unknown> = {
    status,
    observacoes,
    dados_atualizados: ordemServico ? { ordem_servico: ordemServico } : {},
  };
  const resposta = await chamarApi(`/api/crm/vendas/${vendaId}/finalizar_auditoria/`, {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return { ...falha(resposta), valores };
  refresh();
  return { ok: true };
}

export async function enviarRelatorioTempo(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  const data = texto(formulario, "data");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi<{ success?: boolean; detail?: string }>(
    "/api/crm/tratamento/enviar-relatorio/",
    {
      metodo: "POST",
      corpo: data ? { data } : {},
      token,
      empresa: slug,
    },
  );
  if (!resposta.ok) return falha(resposta);
  if (resposta.dados && resposta.dados.success === false) {
    return { erro: resposta.dados.detail || "Falha ao enviar o relatório." };
  }
  refresh();
  return { ok: true };
}

export async function sincronizarLigacoesLote(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/auditoria/ligacoes/sincronizar-lote/", {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true };
}

/** Salva campos do script de auditoria (PATCH na venda). */
export async function salvarScriptAuditoria(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: ERRO_INESPERADO };
  }

  const campos = [
    "cliente_nome_razao_social",
    "cliente_cpf_cnpj",
    "nome_mae",
    "data_nascimento",
    "telefone1",
    "telefone2",
    "cliente_email",
    "cep",
    "logradouro",
    "numero_residencia",
    "complemento",
    "bairro",
    "cidade",
    "estado",
    "observacoes",
    "ordem_servico",
    "data_agendamento",
    "periodo_agendamento",
  ] as const;

  const corpo: Record<string, unknown> = {};
  for (const campo of campos) {
    const valor = texto(formulario, campo);
    if (valor !== "") corpo[campo] = valor;
  }

  if (Object.keys(corpo).length === 0) {
    return { erro: "Nenhum campo preenchido para salvar." };
  }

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

export async function sincronizarVendasPap(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/auditoria/sincronizar-vendas-pap/", {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: mensagemDeErro(resposta.dados) || undefined };
}

export async function iniciarLigacaoAuditoria(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/auditoria/ligacoes/${vendaId}/iniciar/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true };
}
