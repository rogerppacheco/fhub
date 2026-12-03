"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoGovernanca = {
  ok?: boolean;
  erro?: string;
  detalhe?: string;
};

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

function texto(form: FormData, nome: string) {
  return String(form.get(nome) ?? "").trim();
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function salvarContaPap(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const id = texto(form, "id");
  const corpo: Record<string, unknown> = {
    funcao: texto(form, "funcao") || "OUTROS",
    matricula: texto(form, "matricula"),
    senha: texto(form, "senha"),
    dominio: texto(form, "dominio"),
    ativo: texto(form, "ativo") === "1",
  };
  if (!corpo.matricula || (!id && !corpo.senha)) {
    return { erro: "Informe matrícula e senha." };
  }
  if (id && !corpo.senha) delete corpo.senha;
  const token = await tokenOuSair();
  const resposta = await chamarApi(
    id ? `/api/contas-servico-pap/${id}/` : "/api/contas-servico-pap/",
    {
      metodo: id ? "PATCH" : "POST",
      corpo,
      token,
      empresa: slug,
    },
  );
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao salvar conta PAP." };
  }
  refresh();
  return { ok: true, detalhe: id ? "Conta atualizada." : "Conta criada." };
}

export async function excluirContaPap(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !id) return { erro: "Conta inválida." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/contas-servico-pap/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao excluir." };
  }
  refresh();
  return { ok: true, detalhe: "Conta excluída." };
}

export async function salvarMotivoAusencia(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const motivo = texto(form, "motivo");
  if (!SLUG_VALIDO.test(slug) || !motivo) return { erro: "Informe o motivo." };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/presenca/motivos/", {
    metodo: "POST",
    corpo: {
      motivo,
      gera_desconto: texto(form, "gera_desconto") === "1",
    },
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao salvar motivo." };
  }
  refresh();
  return { ok: true, detalhe: "Motivo criado." };
}

export async function excluirMotivoAusencia(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !id) return { erro: "Motivo inválido." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/presenca/motivos/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao excluir motivo." };
  }
  refresh();
  return { ok: true, detalhe: "Motivo excluído." };
}

export async function salvarDiaNaoUtil(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const data = texto(form, "data");
  const descricao = texto(form, "descricao") || "Feriado";
  if (!SLUG_VALIDO.test(slug) || !data) return { erro: "Informe a data." };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/presenca/dias-nao-uteis/", {
    metodo: "POST",
    corpo: { data, descricao },
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao salvar feriado." };
  }
  refresh();
  return { ok: true, detalhe: "Feriado criado." };
}

export async function excluirDiaNaoUtil(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !id) return { erro: "Feriado inválido." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/presenca/dias-nao-uteis/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao excluir feriado." };
  }
  refresh();
  return { ok: true, detalhe: "Feriado excluído." };
}

export async function salvarIsencaoBoleto(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/config-isencao-boleto-volume/", {
    metodo: "PATCH",
    corpo: {
      ativo: texto(form, "ativo") === "1",
      min_vendas_instaladas: Number(texto(form, "min_vendas_instaladas") || "30"),
    },
    token,
    empresa: slug,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha ao salvar isenção." };
  }
  refresh();
  return { ok: true, detalhe: "Isenção boleto atualizada." };
}
