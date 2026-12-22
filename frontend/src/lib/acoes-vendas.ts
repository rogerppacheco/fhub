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

function boolForm(formulario: FormData, nome: string) {
  const v = texto(formulario, nome).toLowerCase();
  return v === "true" || v === "1" || v === "on" || v === "sim";
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

function falha(
  resposta: RespostaDaApi<unknown>,
  campos: string[] = [],
): Pick<EstadoDaVenda, "erro" | "erros"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "A assinatura desta empresa não está ativa. As alterações estão bloqueadas." };
  }
  if (resposta.status === 403) {
    return { erro: "Você não tem permissão para esta ação nesta empresa." };
  }
  if (resposta.status !== 400) return { erro: ERRO_DE_COMUNICACAO };

  const erros: Record<string, string> = {};
  let geral: string | undefined;
  const { dados } = resposta;
  if (typeof dados === "object" && dados !== null && !Array.isArray(dados)) {
    for (const [campo, valor] of Object.entries(dados)) {
      const mensagem = mensagemDeErro(valor);
      if (!mensagem) continue;
      if (campos.includes(campo) || campos.length === 0) erros[campo] = mensagem;
      else geral ??= mensagem;
    }
  } else {
    geral = mensagemDeErro(dados) ?? undefined;
  }
  if (!geral && Object.keys(erros).length === 0) geral = ERRO_INESPERADO;
  return { erro: geral, erros };
}

function corpoVendaDoFormulario(formulario: FormData) {
  const camposStr = [
    "cliente_cpf_cnpj",
    "cliente_nome_razao_social",
    "cliente_email",
    "telefone1",
    "telefone2",
    "nome_mae",
    "data_nascimento",
    "cpf_representante_legal",
    "nome_representante_legal",
    "cep",
    "logradouro",
    "numero_residencia",
    "complemento",
    "bairro",
    "cidade",
    "estado",
    "ponto_referencia",
    "observacoes",
    "ordem_servico",
    "forma_entrada",
    "numero_fixo_portabilidade",
    "periodo_agendamento",
    "data_agendamento",
    "data_abertura",
    "data_criacao",
  ] as const;

  const valores: Record<string, string> = {};
  for (const c of camposStr) valores[c] = texto(formulario, c);

  const temFixo = boolForm(formulario, "tem_fixo");
  const temPortabilidade = temFixo && boolForm(formulario, "tem_portabilidade_fixo");
  const numeroFixoPortabilidade = temPortabilidade ? valores.numero_fixo_portabilidade : "";

  const corpo: Record<string, unknown> = {
    cliente_cpf_cnpj: valores.cliente_cpf_cnpj,
    cliente_nome_razao_social: valores.cliente_nome_razao_social,
    telefone1: valores.telefone1,
    telefone2: valores.telefone2,
    forma_entrada: (valores.forma_entrada || "APP").toUpperCase(),
    tem_fixo: temFixo,
    tem_portabilidade_fixo: temPortabilidade,
    numero_fixo_portabilidade: numeroFixoPortabilidade,
    gerada_os_automatica: boolForm(formulario, "gerada_os_automatica"),
  };

  if (valores.cliente_email) corpo.cliente_email = valores.cliente_email;
  else if (corpo.forma_entrada === "APP") corpo.cliente_email = "";

  for (const c of [
    "nome_mae",
    "data_nascimento",
    "cpf_representante_legal",
    "nome_representante_legal",
    "cep",
    "logradouro",
    "numero_residencia",
    "complemento",
    "bairro",
    "cidade",
    "estado",
    "ponto_referencia",
    "observacoes",
    "ordem_servico",
  ] as const) {
    if (valores[c]) corpo[c] = valores[c];
  }

  const plano = texto(formulario, "plano");
  const forma = texto(formulario, "forma_pagamento");
  const vendedor = texto(formulario, "vendedor");
  const st = texto(formulario, "status_tratamento");
  const se = texto(formulario, "status_esteira");
  if (plano) corpo.plano = Number(plano);
  if (forma) corpo.forma_pagamento = Number(forma);
  if (vendedor) corpo.vendedor = Number(vendedor);
  if (st) corpo.status_tratamento = Number(st);
  if (se) corpo.status_esteira = Number(se);
  if (boolForm(formulario, "reemissao")) corpo.reemissao = true;
  if (texto(formulario, "enviar_whatsapp")) {
    corpo.enviar_whatsapp = boolForm(formulario, "enviar_whatsapp");
  }

  valores.plano = plano;
  valores.forma_pagamento = forma;
  valores.tem_fixo = String(temFixo);
  valores.tem_portabilidade_fixo = String(temPortabilidade);
  valores.numero_fixo_portabilidade = numeroFixoPortabilidade;
  valores.gerada_os_automatica = String(boolForm(formulario, "gerada_os_automatica"));
  return { corpo, valores };
}

/** Cria venda (cliente get_or_create no backend). */
export async function criarVenda(
  _anterior: EstadoDaVenda,
  formulario: FormData,
): Promise<EstadoDaVenda> {
  const slug = texto(formulario, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const { corpo, valores } = corpoVendaDoFormulario(formulario);
  const token = await tokenOuSair();
  const resposta = await chamarApi<{ id: number }>("/api/crm/vendas/", {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return { ...falha(resposta, Object.keys(valores)), valores };
  refresh();
  return { ok: true, id: resposta.dados.id };
}

/** Atualiza venda existente (PUT/PATCH). */
export async function atualizarVenda(
  _anterior: EstadoDaVenda,
  formulario: FormData,
): Promise<EstadoDaVenda> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: ERRO_INESPERADO };
  }
  const { corpo, valores } = corpoVendaDoFormulario(formulario);
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/vendas/${vendaId}/`, {
    metodo: "PATCH",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return { ...falha(resposta, Object.keys(valores)), valores };
  refresh();
  return { ok: true, id: vendaId, detalhe: "Venda atualizada." };
}

export async function excluirVenda(
  _anterior: EstadoDaVenda,
  formulario: FormData,
): Promise<EstadoDaVenda> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(vendaId) || vendaId <= 0) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/vendas/${vendaId}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  refresh();
  return { ok: true, detalhe: "Venda excluída." };
}

export async function duplicarVenda(
  _anterior: EstadoDaVenda,
  formulario: FormData,
): Promise<EstadoDaVenda> {
  const slug = texto(formulario, "slug");
  const idVenda = Number(texto(formulario, "id_venda") || texto(formulario, "venda_id"));
  const ordem = texto(formulario, "ordem_servico") || texto(formulario, "nova_os");
  const dataAg = texto(formulario, "data_agendamento") || texto(formulario, "nova_data_agendamento");
  const periodo =
    texto(formulario, "periodo_agendamento") || texto(formulario, "novo_turno");
  if (!SLUG_VALIDO.test(slug) || !idVenda || !ordem || !dataAg || !periodo) {
    return { erro: "Informe O.S., data e turno para a reemissão." };
  }
  const token = await tokenOuSair();
  const corpo: Record<string, unknown> = {
    id_venda: idVenda,
    ordem_servico: ordem,
    data_agendamento: dataAg,
    periodo_agendamento: periodo,
    enviar_whatsapp: boolForm(formulario, "enviar_whatsapp"),
  };
  const obs = texto(formulario, "observacoes");
  if (obs) corpo.observacoes = obs;
  const resposta = await chamarApi<{ nova_venda_id?: number; message?: string }>(
    "/api/crm/duplicar-venda/",
    { metodo: "POST", corpo, token, empresa: slug },
  );
  if (!resposta.ok) return falha(resposta);
  refresh();
  return {
    ok: true,
    id: resposta.dados.nova_venda_id,
    detalhe: resposta.dados.message || "Reemissão criada.",
  };
}

export async function reenviarWhatsappAprovacao(
  _anterior: EstadoDaVenda,
  formulario: FormData,
): Promise<EstadoDaVenda> {
  const slug = texto(formulario, "slug");
  const vendaId = Number(texto(formulario, "venda_id"));
  if (!SLUG_VALIDO.test(slug) || !vendaId) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/vendas/${vendaId}/reenviar-whatsapp-aprovacao/`, {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  return { ok: true, detalhe: "WhatsApp de aprovação reenviado." };
}

export async function enviarBoasVindas(
  _anterior: EstadoDaVenda,
  formulario: FormData,
): Promise<EstadoDaVenda> {
  const slug = texto(formulario, "slug");
  const data = texto(formulario, "data");
  if (!SLUG_VALIDO.test(slug) || !data) return { erro: "Informe a data de instalação." };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/vendas/enviar-boas-vindas/", {
    metodo: "POST",
    corpo: { data },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  return { ok: true, detalhe: mensagemDeErro(resposta.dados) || "Boas-vindas enviadas." };
}

export async function classificarMeiHistorico(
  _anterior: EstadoDaVenda,
  formulario: FormData,
): Promise<EstadoDaVenda> {
  const slug = texto(formulario, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/vendas/classificar-mei-historico/", {
    metodo: "POST",
    corpo: { limite: 20, offset: 0 },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  return { ok: true, detalhe: mensagemDeErro(resposta.dados) || "Classificação MEI solicitada." };
}

export async function corrigirRazaoSocialCnpj(
  _anterior: EstadoDaVenda,
  formulario: FormData,
): Promise<EstadoDaVenda> {
  const slug = texto(formulario, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/vendas/corrigir-razao-social-cnpj/", {
    metodo: "POST",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta);
  return { ok: true, detalhe: mensagemDeErro(resposta.dados) || "Correção de razões solicitada." };
}
