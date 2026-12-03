"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import type { EstadoAcaoComissao } from "./comissao-modelos";
import { COOKIE_ACESSO } from "./tokens";

const ERRO_DE_COMUNICACAO =
  "Não foi possível falar com o servidor agora. Tente novamente em instantes.";
const ERRO_INESPERADO = "Não foi possível concluir. Atualize a página e tente novamente.";
const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

function falha(resposta: RespostaDaApi<unknown>): Pick<EstadoAcaoComissao, "erro"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "A assinatura desta empresa não está ativa." };
  }
  if (resposta.status === 403) return { erro: "Sem permissão em Comissão." };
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

export async function enviarFolhaWhatsApp(
  _a: EstadoAcaoComissao,
  form: FormData,
): Promise<EstadoAcaoComissao> {
  const slug = texto(form, "slug");
  const ano = Number(texto(form, "ano"));
  const mes = Number(texto(form, "mes"));
  const vendedorId = Number(texto(form, "vendedor_id"));
  const multi = texto(form, "vendedores_ids");
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(ano) || !Number.isFinite(mes)) {
    return { erro: ERRO_INESPERADO };
  }
  const vendedores_ids = multi
    ? multi
        .split(",")
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isFinite(n) && n > 0)
    : [];
  if (Number.isFinite(vendedorId) && vendedorId > 0 && !vendedores_ids.includes(vendedorId)) {
    vendedores_ids.push(vendedorId);
  }
  if (vendedores_ids.length === 0) {
    return { erro: "Selecione ao menos um vendedor." };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/comissionamento/enviar-folha-extrato-whatsapp/", {
    metodo: "POST",
    corpo: { ano, mes, vendedores_ids, fechar_mes: false },
    token,
    empresa: slug,
    tempoLimiteMs: 180_000,
  });
  if (!resposta.ok) return falha(resposta);
  const dados = resposta.dados as { mensagem?: string; enviados?: unknown[]; erros?: unknown[] };
  refresh();
  return {
    ok: true,
    detalhe:
      dados.mensagem ||
      `WhatsApp: ${dados.enviados?.length ?? 0} enviado(s)` +
        (dados.erros?.length ? `, ${dados.erros.length} erro(s)` : ""),
  };
}

export async function fecharPagamentoMes(
  _a: EstadoAcaoComissao,
  form: FormData,
): Promise<EstadoAcaoComissao> {
  const slug = texto(form, "slug");
  const ano = Number(texto(form, "ano"));
  const mes = Number(texto(form, "mes"));
  const totalPago = Number(texto(form, "total_pago") || "0");
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(ano) || !Number.isFinite(mes)) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/fechar-pagamento/", {
    metodo: "POST",
    corpo: {
      ano,
      mes,
      total_pago: Number.isFinite(totalPago) ? totalPago : 0,
    },
    token,
    empresa: slug,
    tempoLimiteMs: 180_000,
  });
  if (!resposta.ok) return falha(resposta);
  const dados = resposta.dados as { mensagem?: string };
  refresh();
  return { ok: true, detalhe: dados.mensagem || "Pagamento do mês fechado." };
}

export async function reabrirPagamentoMes(
  _a: EstadoAcaoComissao,
  form: FormData,
): Promise<EstadoAcaoComissao> {
  const slug = texto(form, "slug");
  const ano = Number(texto(form, "ano"));
  const mes = Number(texto(form, "mes"));
  if (!SLUG_VALIDO.test(slug) || !Number.isFinite(ano) || !Number.isFinite(mes)) {
    return { erro: ERRO_INESPERADO };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/reabrir-pagamento/", {
    metodo: "POST",
    corpo: { ano, mes },
    token,
    empresa: slug,
    tempoLimiteMs: 120_000,
  });
  if (!resposta.ok) return falha(resposta);
  const dados = resposta.dados as { mensagem?: string };
  refresh();
  return { ok: true, detalhe: dados.mensagem || "Mês reaberto." };
}
