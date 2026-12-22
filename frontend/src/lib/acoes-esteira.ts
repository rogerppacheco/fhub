"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import {
  ACAO_ESTEIRA_INICIAL,
  type EstadoAcaoEsteira,
  type PreviaReagendarCliente,
} from "./esteira-modelos";
import { COOKIE_ACESSO } from "./tokens";

const ERRO_COM = "Não foi possível falar com o servidor agora. Tente novamente.";
const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

function boolForm(formulario: FormData, nome: string) {
  const v = texto(formulario, nome).toLowerCase();
  return v === "true" || v === "1" || v === "on" || v === "sim";
}

function nonce() {
  return Date.now();
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

function falha(resposta: RespostaDaApi<unknown>): EstadoAcaoEsteira {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "Assinatura inativa. Alterações bloqueadas.", nonce: nonce() };
  }
  if (resposta.status === 403) {
    return { erro: "Sem permissão para esta ação nesta empresa.", nonce: nonce() };
  }
  const msg = mensagemDeErro(resposta.dados);
  return { erro: msg || ERRO_COM, nonce: nonce() };
}

function slugOk(slug: string) {
  return SLUG_VALIDO.test(slug);
}

export async function patchVendaEsteira(
  _anterior: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  const id = Number(texto(formulario, "venda_id"));
  if (!slugOk(slug) || !Number.isInteger(id) || id < 1) {
    return { erro: "Dados inválidos.", nonce: nonce() };
  }

  const corpo: Record<string, unknown> = {};
  const status = texto(formulario, "status_esteira");
  if (status) corpo.status_esteira = Number(status);

  if (formulario.has("ordem_servico")) {
    const os = texto(formulario, "ordem_servico");
    if (os) corpo.ordem_servico = os;
  }
  if (formulario.has("data_agendamento")) {
    const dataAg = texto(formulario, "data_agendamento");
    if (dataAg) corpo.data_agendamento = dataAg;
  }
  if (formulario.has("periodo_agendamento")) {
    const periodo = texto(formulario, "periodo_agendamento");
    if (periodo) corpo.periodo_agendamento = periodo;
  }
  if (formulario.has("data_instalacao")) {
    const dataInst = texto(formulario, "data_instalacao");
    if (dataInst) corpo.data_instalacao = dataInst;
  }
  if (formulario.has("motivo_pendencia")) {
    const motivo = texto(formulario, "motivo_pendencia");
    corpo.motivo_pendencia = motivo ? Number(motivo) : null;
  }
  // Cuidado técnico 4: só envia observacoes quando o campo existe no formulário,
  // permitindo limpar explicitamente no modal sem apagar por acidente em PATCHs diretos.
  if (formulario.has("observacoes")) {
    corpo.observacoes = texto(formulario, "observacoes");
  }
  if (formulario.has("status_agendamento")) {
    const stAg = texto(formulario, "status_agendamento");
    corpo.status_agendamento = stAg ? Number(stAg) : null;
  }
  if (formulario.has("enviar_whatsapp")) {
    corpo.enviar_whatsapp = boolForm(formulario, "enviar_whatsapp");
  }
  if (formulario.has("enviar_whatsapp_cliente")) {
    corpo.enviar_whatsapp_cliente = boolForm(formulario, "enviar_whatsapp_cliente");
  }
  if (formulario.has("antecipou_instalacao")) {
    corpo.antecipou_instalacao = boolForm(formulario, "antecipou_instalacao");
  }
  if (formulario.has("enviar_boas_vindas")) {
    corpo.enviar_boas_vindas = boolForm(formulario, "enviar_boas_vindas");
  }

  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/vendas/${id}/`, {
    metodo: "PATCH",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: `Venda #${id} atualizada.`, id, nonce: nonce() };
}

export async function iniciarConsultaStatusPap(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido.", nonce: nonce() };
  const token = await tokenOuSair();
  const corpo: Record<string, unknown> = {
    aba: texto(formulario, "aba") || "TODOS",
    busca: texto(formulario, "busca"),
    data_agendamento_dia: texto(formulario, "data_agendamento_dia"),
    periodo_agendamento: texto(formulario, "periodo_agendamento"),
    status_agendamento: texto(formulario, "status_agendamento"),
    tipo_pendencia: texto(formulario, "tipo_pendencia"),
    motivo_pendencia: texto(formulario, "motivo_pendencia"),
  };
  const resposta = await chamarApi<{ total_pedidos?: number }>(
    "/api/crm/esteira/consulta-status-pap/iniciar/",
    {
      metodo: "POST",
      corpo,
      token,
      empresa: slug,
    },
  );
  if (!resposta.ok) return falha(resposta);
  refresh();
  const total = resposta.dados?.total_pedidos;
  return {
    ok: true,
    detalhe:
      typeof total === "number"
        ? `Consulta PAP iniciada para ${total} pedido(s).`
        : "Consulta PAP iniciada.",
    nonce: nonce(),
  };
}

export async function cancelarConsultaStatusPap(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido.", nonce: nonce() };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/esteira/consulta-status-pap/cancelar/", {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Consulta PAP cancelada.", nonce: nonce() };
}

export async function iniciarNioMassa(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido.", nonce: nonce() };
  const token = await tokenOuSair();
  const corpo = {
    aba: texto(formulario, "aba") || "PENDEN",
    busca: texto(formulario, "busca"),
    periodo_agendamento: texto(formulario, "periodo_agendamento"),
    status_agendamento: texto(formulario, "status_agendamento"),
    tipo_pendencia: texto(formulario, "tipo_pendencia"),
    motivo_pendencia: texto(formulario, "motivo_pendencia"),
  };
  const resposta = await chamarApi<{ total_pedidos?: number }>(
    "/api/crm/esteira/nio-reagendamento/iniciar/",
    {
      metodo: "POST",
      corpo,
      token,
      empresa: slug,
    },
  );
  if (!resposta.ok) return falha(resposta);
  refresh();
  const total = resposta.dados?.total_pedidos;
  return {
    ok: true,
    detalhe:
      typeof total === "number"
        ? `Reagendamento Nio em massa iniciado para ${total} pedido(s).`
        : "Reagendamento Nio em massa iniciado.",
    nonce: nonce(),
  };
}

export async function cancelarNio(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido.", nonce: nonce() };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/esteira/nio-reagendamento/cancelar/", {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Reagendamento Nio cancelado.", nonce: nonce() };
}

export async function nioUnitario(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  const id = Number(texto(formulario, "venda_id"));
  if (!slugOk(slug) || !id) return { erro: "Dados inválidos.", nonce: nonce() };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/esteira/nio-reagendamento/${id}/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: `Reagendamento Nio iniciado para venda #${id}.`, id, nonce: nonce() };
}

export async function possoAntecipar(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  const id = Number(texto(formulario, "venda_id"));
  if (!slugOk(slug) || !id) return { erro: "Dados inválidos.", nonce: nonce() };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/esteira/posso-antecipar/${id}/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return {
    ok: true,
    detalhe: `Pergunta "Posso antecipar?" enviada ao vendedor (venda #${id}).`,
    id,
    nonce: nonce(),
  };
}

export async function possoReagendar(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  const id = Number(texto(formulario, "venda_id"));
  if (!slugOk(slug) || !id) return { erro: "Dados inválidos.", nonce: nonce() };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/esteira/posso-reagendar/${id}/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return {
    ok: true,
    detalhe: `Fluxo "Posso reagendar?" enviado ao consultor (venda #${id}).`,
    id,
    nonce: nonce(),
  };
}

export async function salvarConfigEsteira(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido.", nonce: nonce() };
  const token = await tokenOuSair();
  const corpo: Record<string, unknown> = {
    whatsapp_backoffice: texto(formulario, "whatsapp_backoffice"),
    relatorio_pendencia_cliente_ativo: boolForm(
      formulario,
      "relatorio_pendencia_cliente_ativo",
    ),
  };
  const h1 = texto(formulario, "relatorio_pendencia_cliente_horario_1");
  if (h1) corpo.relatorio_pendencia_cliente_horario_1 = h1;
  const h2 = texto(formulario, "relatorio_pendencia_cliente_horario_2");
  if (h2) corpo.relatorio_pendencia_cliente_horario_2 = h2;
  const resposta = await chamarApi("/api/crm/esteira/config/", {
    metodo: "PATCH",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Configuração WhatsApp da Esteira salva.", nonce: nonce() };
}

export async function enviarLembreteInstalacao(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido.", nonce: nonce() };
  const token = await tokenOuSair();
  const resposta = await chamarApi<{ detail?: string; enviados?: number }>(
    "/api/crm/esteira/enviar-lembrete-instalacao/",
    {
      metodo: "POST",
      corpo: {
        data: texto(formulario, "data"),
        periodo: texto(formulario, "periodo") || undefined,
      },
      token,
      empresa: slug,
    },
  );
  if (!resposta.ok) return falha(resposta);
  refresh();
  const detalhe =
    resposta.dados?.detail ||
    (typeof resposta.dados?.enviados === "number"
      ? `Lembrete enviado para ${resposta.dados.enviados} cliente(s).`
      : "Lembrete de instalação enviado.");
  return { ok: true, detalhe, nonce: nonce() };
}

export async function reagendarClienteLote(
  _a: EstadoAcaoEsteira,
  formulario: FormData,
): Promise<EstadoAcaoEsteira> {
  const slug = texto(formulario, "slug");
  if (!slugOk(slug)) return { erro: "Slug inválido.", nonce: nonce() };
  const token = await tokenOuSair();

  const params = new URLSearchParams();
  for (const chave of [
    "status",
    "search",
    "periodo_agendamento",
    "tipo_pendencia",
    "motivo_pendencia",
    "data_agendamento_dia",
  ]) {
    const v = texto(formulario, chave);
    if (v) params.set(chave, v);
  }

  const confirmar = boolForm(formulario, "confirmar");
  const qs = params.toString();
  const resposta = await chamarApi<PreviaReagendarCliente>(
    `/api/crm/vendas/reagendar-cliente-lote/${qs ? `?${qs}` : ""}`,
    {
      metodo: "POST",
      // O backend lê request.data.get('confirmar') no body JSON
      corpo: { confirmar },
      token,
      empresa: slug,
    },
  );
  if (!resposta.ok) return falha(resposta);
  const previa = resposta.dados;
  if (confirmar) {
    refresh();
    return {
      ok: true,
      previa,
      detalhe: `Reagendamento com cliente disparado para ${previa.a_enviar} pedido(s).`,
      nonce: nonce(),
    };
  }
  return {
    ok: true,
    previa,
    detalhe: `${previa.a_enviar} pedido(s) elegível(is) de ${previa.total} no filtro atual.`,
    nonce: nonce(),
  };
}

export { ACAO_ESTEIRA_INICIAL };
