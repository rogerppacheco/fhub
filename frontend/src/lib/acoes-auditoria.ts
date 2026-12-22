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
  const dataAgendamento = texto(formulario, "data_agendamento");
  const periodoAgendamento = texto(formulario, "periodo_agendamento");
  const dadosJsonBruto = texto(formulario, "dados_atualizados_json");
  const valores = { status, observacoes, ordem_servico: ordemServico };

  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0 || !status) {
    return { erro: ERRO_INESPERADO, valores };
  }
  if (status.toUpperCase() === "CADASTRADA" && !ordemServico) {
    return { erro: "Informe a O.S. para cadastrar a venda.", valores };
  }

  let dadosAtualizados: Record<string, unknown> = {};
  if (dadosJsonBruto) {
    try {
      const parsed = JSON.parse(dadosJsonBruto);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        dadosAtualizados = parsed as Record<string, unknown>;
      }
    } catch {
      /* fallback para campos diretos */
    }
  }
  if (ordemServico) dadosAtualizados.ordem_servico = ordemServico;
  if (dataAgendamento) dadosAtualizados.data_agendamento = dataAgendamento;
  if (periodoAgendamento) dadosAtualizados.periodo_agendamento = periodoAgendamento;

  const token = await tokenOuSair();
  const corpo: Record<string, unknown> = {
    status,
    observacoes,
    dados_atualizados: dadosAtualizados,
  };
  const resposta = await chamarApi<{ detail?: string; message?: string }>(
    `/api/crm/vendas/${vendaId}/finalizar_auditoria/`,
    {
      metodo: "POST",
      corpo,
      token,
      empresa: slug,
    },
  );
  if (!resposta.ok) return { ...falha(resposta), valores };
  refresh();
  return {
    ok: true,
    detalhe: resposta.dados?.message || resposta.dados?.detail || "Auditoria finalizada.",
  };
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
    "cpf_representante_legal",
    "nome_representante_legal",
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
    "ponto_referencia",
    "banco_dacc",
    "agencia_dacc",
    "conta_dacc",
    "digito_dacc",
    "observacoes",
    "ordem_servico",
    "data_agendamento",
    "periodo_agendamento",
  ] as const;

  const corpo: Record<string, unknown> = {};
  for (const campo of campos) {
    if (!formulario.has(campo)) continue;
    const valor = texto(formulario, campo);
    if (campo === "data_nascimento" || campo === "data_agendamento") {
      if (valor !== "") corpo[campo] = valor;
      continue;
    }
    if (valor !== "" || campo === "observacoes" || campo === "complemento" || campo.endsWith("_dacc")) {
      corpo[campo] = valor;
    }
  }

  const plano = texto(formulario, "plano");
  if (plano) corpo.plano = Number(plano);
  const formaPagto = texto(formulario, "forma_pagamento");
  if (formaPagto) corpo.forma_pagamento = Number(formaPagto);
  const mesNascPap = texto(formulario, "mes_nascimento_pap");
  if (mesNascPap) corpo.mes_nascimento_pap = Number(mesNascPap);

  if (formulario.has("tem_fixo")) {
    const temFixo = texto(formulario, "tem_fixo").toLowerCase() === "true";
    const temPort = temFixo && texto(formulario, "tem_portabilidade_fixo").toLowerCase() === "true";
    corpo.tem_fixo = temFixo;
    corpo.tem_portabilidade_fixo = temPort;
    corpo.numero_fixo_portabilidade = temPort ? texto(formulario, "numero_fixo_portabilidade") : "";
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
  return { ok: true, detalhe: "Alterações salvas." };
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

export async function consultarBiometriaBrPronto(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi<{
    ok?: boolean;
    aprovada?: boolean;
    data_mais_recente_apta?: string | null;
    error?: string;
    registros?: unknown[];
  }>("/api/crm/consultar-biometria-brpronto/", {
    metodo: "POST",
    corpo: { venda_id: vendaId },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  if (resposta.dados?.ok === false) {
    return { erro: resposta.dados.error || "Falha na consulta Br Pronto." };
  }
  refresh();
  const apta = resposta.dados?.data_mais_recente_apta
    ? ` · apta ${resposta.dados.data_mais_recente_apta}`
    : "";
  return {
    ok: true,
    detalhe: resposta.dados?.aprovada
      ? `Biometria APROVADA${apta}`
      : `Biometria NÃO aprovada${apta}`,
  };
}

/** Inicia busca PAP online (coleta Playwright). */
export async function iniciarBuscaPapOnline(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria & { buscaId?: number }> {
  const slug = texto(formulario, "slug");
  const periodo = texto(formulario, "periodo") || "hoje";
  const dataInicio = texto(formulario, "data_inicio");
  const dataFim = texto(formulario, "data_fim");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };

  const corpo: Record<string, unknown> = { periodo };
  if (periodo === "personalizado") {
    corpo.data_inicio = dataInicio;
    corpo.data_fim = dataFim;
  }

  const token = await tokenOuSair();
  const resposta = await chamarApi<{
    busca_id?: number;
    status?: { id?: number };
    error?: string;
    detail?: string;
    mensagem?: string;
  }>("/api/crm/historico/importar-vendas/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
  });

  const dados = (resposta.dados || {}) as {
    busca_id?: number;
    status?: { id?: number };
    mensagem?: string;
  };
  const buscaId = dados.busca_id || dados.status?.id;

  // 409 = busca já em andamento — seguimos o ID retornado (paridade legado).
  if (!resposta.ok && resposta.status !== 409 && resposta.status !== 202) {
    return falha(resposta);
  }
  if (!buscaId) {
    return { erro: dados.mensagem || mensagemDeErro(resposta.dados) || "Busca sem ID." };
  }
  return {
    ok: true,
    buscaId,
    detalhe:
      resposta.status === 409
        ? `Busca #${buscaId} já em andamento — acompanhando.`
        : `Busca #${buscaId} iniciada.`,
  };
}

export async function statusBuscaPapOnline(
  slug: string,
  buscaId: number,
): Promise<EstadoAcaoAuditoria & { status?: Record<string, unknown> }> {
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(buscaId)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi<Record<string, unknown>>(
    `/api/crm/funil-venda-wpp/historico-pap/status/?id=${buscaId}`,
    { token, empresa: slug },
  );
  if (!resposta.ok) return falha(resposta);
  return { ok: true, status: resposta.dados };
}

export async function sincronizarBuscaPapOnline(
  slug: string,
  buscaId: number,
): Promise<EstadoAcaoAuditoria & { criadas?: number }> {
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(buscaId)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi<{ criadas?: number; error?: string }>(
    "/api/crm/historico/importar-vendas/",
    {
      metodo: "POST",
      corpo: { apenas_sincronizar: true, busca_id: buscaId },
      token,
      empresa: slug,
    },
  );
  if (!resposta.ok) return falha(resposta);
  refresh();
  return {
    ok: true,
    criadas: resposta.dados?.criadas,
    detalhe: `Vendas criadas: ${resposta.dados?.criadas ?? "?"}`,
  };
}

export async function downloadExcelPapOnline(
  slug: string,
  buscaId?: number,
): Promise<EstadoAcaoAuditoria & { arquivo_base64?: string; nome_arquivo?: string }> {
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const params = new URLSearchParams({ escopo: "periodo" });
  if (buscaId) params.set("id", String(buscaId));
  const resposta = await chamarApi<{
    arquivo_base64?: string;
    nome_arquivo?: string;
    error?: string;
    detail?: string;
  }>(`/api/crm/funil-venda-wpp/historico-pap/download/?${params}`, {
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  if (!resposta.dados?.arquivo_base64) {
    return { erro: resposta.dados?.error || "Sem arquivo Excel. Faça uma busca PAP antes." };
  }
  return {
    ok: true,
    arquivo_base64: resposta.dados.arquivo_base64,
    nome_arquivo: resposta.dados.nome_arquivo || "Historico_PAP.xlsx",
  };
}

/** Envia máscara Sem SLOT (multipart: print PAP + data/turno desejados). */
export async function enviarSemSlot(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  const vendaId = texto(formulario, "venda_id");
  if (!SLUG_VALIDO.test(slug) || !vendaId) return { erro: ERRO_INESPERADO };

  const token = await tokenOuSair();
  const corpo = new FormData();
  for (const [chave, valor] of formulario.entries()) {
    if (chave === "slug") continue;
    corpo.append(chave, valor);
  }
  if (!corpo.has("venda_id")) corpo.set("venda_id", vendaId);

  const resposta = await chamarApi("/api/crm/auditoria/sem-slot/enviar/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
    tempoLimiteMs: 60_000,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: mensagemDeErro(resposta.dados) || "Sem SLOT enviado." };
}

/** Envia pedido de ajuda GC (multipart opcional com evidência). */
export async function enviarPedidoAjudaGc(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };

  const token = await tokenOuSair();
  const corpo = new FormData();
  for (const [chave, valor] of formulario.entries()) {
    if (chave === "slug") continue;
    corpo.append(chave, valor);
  }
  if (!corpo.has("origem")) corpo.set("origem", "auditoria");

  const resposta = await chamarApi("/api/crm/pedido-ajuda-gc/enviar/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
    tempoLimiteMs: 60_000,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Pedido de ajuda enviado ao GC." };
}

/** Envia resumo do plano ao cliente via WhatsApp. */
export async function enviarResumoPlanoWhatsapp(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/vendas/${vendaId}/enviar-resumo-plano-whatsapp/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Resumo enviado ao cliente." };
}

/** Inicia ligação com destino/ramal (Sonax) ou origem (Zenvia). */
export async function iniciarLigacaoComOpcoes(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  const destino = texto(formulario, "destino") || texto(formulario, "numero_destino");
  const ramal = texto(formulario, "ramal");
  const origem = texto(formulario, "numero_origem") || texto(formulario, "source_number");
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const corpo: Record<string, unknown> = {};
  if (destino) corpo.destino = destino;
  if (ramal) corpo.ramal = ramal;
  if (origem) {
    corpo.numero_origem = origem;
    corpo.source_number = origem;
  }
  const resposta = await chamarApi(`/api/crm/auditoria/ligacoes/${vendaId}/iniciar/`, {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Ligação iniciada." };
}

export async function sincronizarLigacaoIndividual(
  _anterior: EstadoAcaoAuditoria,
  formulario: FormData,
): Promise<EstadoAcaoAuditoria> {
  const slug = texto(formulario, "slug");
  const ligacaoId = Number(texto(formulario, "ligacao_id"));
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(ligacaoId) || ligacaoId <= 0) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/auditoria/ligacoes/${ligacaoId}/sincronizar/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Gravação sincronizada." };
}
