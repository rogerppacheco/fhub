"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoImportacao = { ok?: boolean; erro?: string; detalhe?: string };

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;

const ENDPOINTS: Record<string, { path: string; campo: string }> = {
  dfv: { path: "/api/crm/importar-dfv/", campo: "file" },
  gdp: { path: "/api/crm/importar-gdp/", campo: "file" },
  mapa: { path: "/api/crm/importar-kml/", campo: "file" },
  osab: { path: "/api/crm/import/osab/", campo: "file" },
  churn: { path: "/api/crm/import/churn/", campo: "file" },
  ciclo: { path: "/api/crm/import/ciclo-pagamento/", campo: "file" },
  legado: { path: "/api/crm/import/legado/", campo: "file" },
  agendamento: { path: "/api/crm/import/agendamento/", campo: "file" },
  recompra: { path: "/api/crm/import/recompra/", campo: "arquivo" },
  fpd: { path: "/api/bonus-m10/importar-fpd/", campo: "file" },
  cnpj: { path: "/api/crm/importar-cnpj/", campo: "file" },
};

function texto(form: FormData, nome: string) {
  return String(form.get(nome) ?? "").trim();
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function enviarImportacao(
  _a: EstadoImportacao,
  form: FormData,
): Promise<EstadoImportacao> {
  const slug = texto(form, "slug");
  const tipo = texto(form, "tipo");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const conf = ENDPOINTS[tipo];
  if (!conf) return { erro: "Tipo de importação inválido." };
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { erro: "Selecione um arquivo." };
  }
  const token = await tokenOuSair();
  const corpo = new FormData();
  corpo.append(conf.campo, arquivo, arquivo.name);
  if (tipo === "osab" && texto(form, "enviar_whatsapp") === "1") {
    corpo.append("enviar_whatsapp", "true");
  }
  const resposta = await chamarApi(conf.path, {
    metodo: "POST",
    corpo,
    token,
    empresa: slug,
    tempoLimiteMs: 300_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Falha no upload." };
  }
  refresh();
  return { ok: true, detalhe: "Importação enviada." };
}

export async function cancelarLogOsab(
  _a: EstadoImportacao,
  form: FormData,
): Promise<EstadoImportacao> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !/^\d+$/.test(id)) return { erro: "Dados inválidos." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/logs-osab/${id}/cancelar/`, {
    metodo: "POST",
    token,
    empresa: slug,
    tempoLimiteMs: 60_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Não foi possível cancelar." };
  }
  refresh();
  return { ok: true };
}

export async function reverterLogOsab(
  _a: EstadoImportacao,
  form: FormData,
): Promise<EstadoImportacao> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !/^\d+$/.test(id)) return { erro: "Dados inválidos." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/logs-osab/${id}/reverter/`, {
    metodo: "POST",
    token,
    empresa: slug,
    tempoLimiteMs: 120_000,
  });
  if (!resposta.ok) {
    if (resposta.status === 401) redirect("/sair");
    return { erro: mensagemDeErro(resposta.dados) || "Não foi possível reverter." };
  }
  refresh();
  return { ok: true };
}
