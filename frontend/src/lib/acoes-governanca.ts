"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { anoAtualSP } from "@/lib/datas";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type EstadoGovernanca = {
  ok?: boolean;
  erro?: string;
  detalhe?: string;
};

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;
const ID_VALIDO = /^[1-9]\d*$/;

function texto(form: FormData, nome: string) {
  return String(form.get(nome) ?? "").trim();
}

function marcado(form: FormData, nome: string) {
  return texto(form, nome) === "1" || form.get(nome) === "on";
}

async function tokenOuSair() {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

async function falhaApi(resposta: { ok: false; status: number; dados: unknown }, fallback: string) {
  if (resposta.status === 401) redirect("/sair");
  return { erro: mensagemDeErro(resposta.dados) || fallback };
}

/* ─── Contas PAP ─── */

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
    ativo: marcado(form, "ativo"),
  };
  if (!corpo.matricula || (!id && !corpo.senha)) {
    return { erro: "Informe matrícula e senha." };
  }
  if (id && !corpo.senha) delete corpo.senha;
  const token = await tokenOuSair();
  const resposta = await chamarApi(
    id ? `/api/contas-servico-pap/${id}/` : "/api/contas-servico-pap/",
    { metodo: id ? "PATCH" : "POST", corpo, token, empresa: slug },
  );
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar conta PAP.");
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
  if (!resposta.ok) return falhaApi(resposta, "Falha ao excluir.");
  refresh();
  return { ok: true, detalhe: "Conta excluída." };
}

/* ─── Motivos / Feriados / Isenção ─── */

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
    corpo: { motivo, gera_desconto: marcado(form, "gera_desconto") },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar motivo.");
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
  if (!resposta.ok) return falhaApi(resposta, "Falha ao excluir motivo.");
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
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar feriado.");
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
  if (!resposta.ok) return falhaApi(resposta, "Falha ao excluir feriado.");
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
      ativo: marcado(form, "ativo"),
      min_vendas_instaladas: Number(texto(form, "min_vendas_instaladas") || "30"),
    },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar isenção.");
  refresh();
  return { ok: true, detalhe: "Isenção boleto atualizada." };
}

/* ─── Grupos / permissões (Perfis de acesso) ─── */

export async function salvarGrupo(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  const name = texto(form, "name");
  if (!SLUG_VALIDO.test(slug) || !name) return { erro: "Informe o nome do perfil." };
  const permissions = form
    .getAll("permissions")
    .map((v) => Number(String(v)))
    .filter((n) => Number.isFinite(n) && n > 0);
  const token = await tokenOuSair();
  const resposta = await chamarApi(id ? `/api/grupos/${id}/` : "/api/grupos/", {
    metodo: id ? "PUT" : "POST",
    corpo: { name, permissions },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar perfil.");
  refresh();
  return { ok: true, detalhe: id ? "Perfil atualizado." : "Perfil criado." };
}

export async function excluirGrupo(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id)) return { erro: "Perfil inválido." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/grupos/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao excluir perfil.");
  refresh();
  return { ok: true, detalhe: "Perfil excluído." };
}

/* ─── Automação WhatsApp ─── */

export async function salvarRegraAutomacao(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  const nome = texto(form, "nome");
  if (!SLUG_VALIDO.test(slug) || !nome) return { erro: "Informe o nome da regra." };
  const gruposRaw = texto(form, "destinos_grupos");
  const numerosRaw = texto(form, "destinos_numeros");
  const destinos_grupos = gruposRaw
    ? gruposRaw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)
    : [];
  const destinos_numeros = numerosRaw
    ? numerosRaw.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean)
    : [];
  const corpo = {
    nome,
    ativo: marcado(form, "ativo"),
    evento_gatilho: texto(form, "evento_gatilho") || "NOVO_CDOI",
    destinos_grupos,
    destinos_numeros,
    template_mensagem: texto(form, "template_mensagem"),
  };
  const token = await tokenOuSair();
  const resposta = await chamarApi(
    id ? `/api/regras-automacao/${id}/` : "/api/regras-automacao/",
    { metodo: id ? "PATCH" : "POST", corpo, token, empresa: slug },
  );
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar regra.");
  refresh();
  return { ok: true, detalhe: id ? "Regra atualizada." : "Regra criada." };
}

export async function excluirRegraAutomacao(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id)) return { erro: "Regra inválida." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/regras-automacao/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao excluir regra.");
  refresh();
  return { ok: true, detalhe: "Regra excluída." };
}

/* ─── Comissionamento ─── */

export async function salvarFaixaComissao(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const corpo: Record<string, unknown> = {
    perfil: texto(form, "perfil") || null,
    finalidade: texto(form, "finalidade") || "COMISSAO",
    faixa_nome: texto(form, "faixa_nome"),
    min_vendas: Number(texto(form, "min_vendas") || "0"),
    max_vendas: Number(texto(form, "max_vendas") || "99999"),
  };
  const vendedor = texto(form, "vendedor");
  if (vendedor) corpo.vendedor = Number(vendedor);
  if (!corpo.faixa_nome) return { erro: "Informe o nome da faixa." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(
    id ? `/api/crm/regras-comissao-faixa/${id}/` : "/api/crm/regras-comissao-faixa/",
    { metodo: id ? "PATCH" : "POST", corpo, token, empresa: slug },
  );
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar faixa.");
  refresh();
  return { ok: true, detalhe: id ? "Faixa atualizada." : "Faixa criada." };
}

export async function excluirFaixaComissao(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id)) return { erro: "Faixa inválida." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/regras-comissao-faixa/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao excluir faixa.");
  refresh();
  return { ok: true, detalhe: "Faixa excluída." };
}

export async function salvarMatrizComissao(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const json = texto(form, "faixas_json");
  if (!SLUG_VALIDO.test(slug) || !json) return { erro: "Dados da matriz inválidos." };
  let faixas: unknown;
  try {
    faixas = JSON.parse(json);
  } catch {
    return { erro: "JSON da matriz inválido." };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/comissao-matriz/", {
    metodo: "PUT",
    corpo: { faixas },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar matriz.");
  refresh();
  return { ok: true, detalhe: "Matriz salva." };
}

export async function salvarConfigComissaoVendedor(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const ano = Number(texto(form, "ano"));
  const mes = Number(texto(form, "mes"));
  const json = texto(form, "configs_json");
  if (!SLUG_VALIDO.test(slug) || !ano || !mes || !json) {
    return { erro: "Informe ano, mês e configurações." };
  }
  let configs: unknown;
  try {
    configs = JSON.parse(json);
  } catch {
    return { erro: "JSON de configs inválido." };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/config-comissao-vendedor/salvar-mes/", {
    metodo: "POST",
    corpo: { ano, mes, configs },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar configs de vendedor.");
  refresh();
  return { ok: true, detalhe: "Configs do mês salvas." };
}

function numeroOuNulo(valor: string) {
  if (!valor) return null;
  const n = Number(valor.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

function corpoConfigVendedor(form: FormData) {
  const manual = texto(form, "usar_valor_manual") === "SIM";
  let valores: unknown = [];
  if (manual) {
    try {
      valores = JSON.parse(texto(form, "valores_por_plano") || "[]");
    } catch {
      valores = [];
    }
  }
  return {
    usar_valor_manual: manual,
    desconta_boleto_pap: texto(form, "desconta_boleto_pap") !== "NAO",
    valores_por_plano: valores,
    desconto_boleto: numeroOuNulo(texto(form, "desconto_boleto")),
    desconto_inclusao: numeroOuNulo(texto(form, "desconto_inclusao")),
    desconto_instalacao: numeroOuNulo(texto(form, "desconto_instalacao")),
    adiantar_cnpj: numeroOuNulo(texto(form, "adiantar_cnpj")),
  };
}

export async function salvarConfigVendedorMes(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const usuario = texto(form, "usuario");
  const ano = Number(texto(form, "ano"));
  const mes = Number(texto(form, "mes"));
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(usuario) || !ano || mes < 1 || mes > 12) {
    return { erro: "Selecione o mês e o vendedor." };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/config-comissao-vendedor/${usuario}/`, {
    metodo: "PUT",
    corpo: { ...corpoConfigVendedor(form), ano, mes },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar regras do vendedor.");
  refresh();
  return { ok: true, detalhe: "Regras salvas para o mês selecionado." };
}

export async function replicarConfigVendedorAno(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const usuario = texto(form, "usuario");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(usuario)) {
    return { erro: "Selecione um vendedor." };
  }
  if (texto(form, "usar_valor_manual") !== "SIM") {
    return { erro: "Ative valor manual e preencha os valores por plano antes de replicar." };
  }
  const ano = anoAtualSP();
  const base = { ...corpoConfigVendedor(form), usar_valor_manual: true };
  const token = await tokenOuSair();
  let ok = 0;
  const mesesComFalha: number[] = [];
  const lotes = [
    [1, 2, 3, 4],
    [5, 6, 7, 8],
    [9, 10, 11, 12],
  ];
  for (const lote of lotes) {
    const resultados = await Promise.all(
      lote.map(async (mes) => {
        const resposta = await chamarApi(`/api/crm/config-comissao-vendedor/${usuario}/`, {
          metodo: "PUT",
          corpo: { ...base, ano, mes },
          token,
          empresa: slug,
          tempoLimiteMs: 30_000,
        });
        return { mes, ok: resposta.ok };
      }),
    );
    for (const r of resultados) {
      if (r.ok) ok += 1;
      else mesesComFalha.push(r.mes);
    }
  }
  refresh();
  if (mesesComFalha.length === 0) {
    return { ok: true, detalhe: `Valores manuais replicados para os 12 meses de ${ano}.` };
  }
  return {
    erro: `Replicado em ${ok} mês(es). Falha no(s) mês(es): ${mesesComFalha.join(", ")}.`,
  };
}

async function importarPlanilhaComissao(
  form: FormData,
  caminho: string,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File) || arquivo.size === 0) {
    return { erro: "Selecione um arquivo Excel ou CSV." };
  }
  const corpo = new FormData();
  corpo.append("arquivo", arquivo, arquivo.name);
  const token = await tokenOuSair();
  const resposta = await chamarApi<{ importados?: number; erros?: string[]; error?: string }>(
    caminho,
    { metodo: "POST", corpo, token, empresa: slug, tempoLimiteMs: 60_000 },
  );
  if (!resposta.ok) return falhaApi(resposta, "Falha ao importar a planilha.");
  refresh();
  const erros = resposta.dados.erros ?? [];
  const extra = erros.length ? ` Erros: ${erros.slice(0, 5).join("; ")}` : "";
  return { ok: true, detalhe: `Importados: ${resposta.dados.importados ?? 0}.${extra}` };
}

export async function importarRegrasFaixa(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  return importarPlanilhaComissao(form, "/api/crm/regras-comissao-faixa/importar/");
}

export async function importarConfigVendedores(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  return importarPlanilhaComissao(form, "/api/crm/config-comissao-vendedor/importar/");
}

export async function sincronizarCidadesOferta(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const token = await tokenOuSair();
  const resposta = await chamarApi<{ mensagem?: string; total_ativos?: number }>(
    "/api/crm/cidades-oferta-especial/sincronizar/",
    { metodo: "POST", corpo: {}, token, empresa: slug, tempoLimiteMs: 60_000 },
  );
  if (!resposta.ok) return falhaApi(resposta, "Falha ao sincronizar cidades.");
  refresh();
  const total = resposta.dados.total_ativos;
  return {
    ok: true,
    detalhe:
      resposta.dados.mensagem ||
      (total != null
        ? `Lista canônica sincronizada. Cidades ativas: ${total}.`
        : "Lista canônica de cidades sincronizada."),
  };
}

export async function editarDataLancamentoFinanceiro(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  const data = texto(form, "data");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id) || !/^\d{4}-\d{2}-\d{2}$/.test(data)) {
    return { erro: "Informe a data no formato AAAA-MM-DD." };
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/lancamentos-financeiros/${id}/`, {
    metodo: "PATCH",
    corpo: { data },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao editar a data.");
  refresh();
  return { ok: true, detalhe: "Data do lançamento atualizada." };
}

export async function salvarCidadeOferta(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  const uf = texto(form, "uf").toUpperCase();
  const municipio = texto(form, "municipio");
  if (!SLUG_VALIDO.test(slug) || uf.length !== 2 || !municipio) {
    return { erro: "Informe UF (2 letras) e município." };
  }
  const ativoBruto = texto(form, "ativo");
  const corpo = {
    uf,
    municipio,
    ativo:
      ativoBruto === "1" ||
      ativoBruto === "true" ||
      ativoBruto === "SIM" ||
      form.get("ativo") === "on",
  };
  const token = await tokenOuSair();
  const resposta = await chamarApi(
    id ? `/api/crm/cidades-oferta-especial/${id}/` : "/api/crm/cidades-oferta-especial/",
    { metodo: id ? "PATCH" : "POST", corpo, token, empresa: slug },
  );
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar cidade.");
  refresh();
  return { ok: true, detalhe: id ? "Cidade atualizada." : "Cidade criada." };
}

export async function excluirCidadeOferta(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id)) return { erro: "Cidade inválida." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/cidades-oferta-especial/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao excluir cidade.");
  refresh();
  return { ok: true, detalhe: "Cidade excluída." };
}

export async function salvarComissaoOperadora(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  const plano = texto(form, "plano");
  if (!SLUG_VALIDO.test(slug) || !plano) return { erro: "Informe o plano." };
  const corpo: Record<string, unknown> = {
    plano: Number(plano),
    valor_base: texto(form, "valor_base") || "0",
    bonus_transicao: texto(form, "bonus_transicao") || "0",
    data_inicio_bonus: texto(form, "data_inicio_bonus") || null,
    data_fim_bonus: texto(form, "data_fim_bonus") || null,
  };
  const token = await tokenOuSair();
  const resposta = await chamarApi(
    id ? `/api/crm/comissoes-operadora/${id}/` : "/api/crm/comissoes-operadora/",
    { metodo: id ? "PATCH" : "POST", corpo, token, empresa: slug },
  );
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar comissão da operadora.");
  refresh();
  return { ok: true, detalhe: "Comissão da operadora salva." };
}

export async function excluirComissaoOperadora(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id)) return { erro: "Registro inválido." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/comissoes-operadora/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao excluir.");
  refresh();
  return { ok: true, detalhe: "Excluído." };
}

export async function salvarCampanha(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  const nome = texto(form, "nome");
  if (!SLUG_VALIDO.test(slug) || !nome) return { erro: "Informe o nome da campanha." };
  let regrasMeta: Array<{ meta: number; valor_premio: number }> = [];
  try {
    const bruto = JSON.parse(texto(form, "regras_json") || "[]") as Array<{
      meta?: number;
      valor_premio?: number;
    }>;
    regrasMeta = bruto
      .map((item) => ({
        meta: Number(item.meta),
        valor_premio: Number(item.valor_premio),
      }))
      .filter((item) => item.meta > 0 && Number.isFinite(item.valor_premio));
  } catch {
    return { erro: "Faixas de premiação inválidas." };
  }
  if (!regrasMeta.length) return { erro: "Adicione ao menos uma faixa de premiação." };
  const ids = (nomeCampo: string) =>
    form
      .getAll(nomeCampo)
      .map((valor) => Number(valor))
      .filter((n) => Number.isFinite(n) && n > 0);
  const corpo: Record<string, unknown> = {
    nome,
    data_inicio: texto(form, "data_inicio") || null,
    data_fim: texto(form, "data_fim") || null,
    meta_vendas: regrasMeta[0]?.meta ?? 0,
    valor_premio: String(regrasMeta[0]?.valor_premio ?? 0),
    tipo_meta: texto(form, "tipo_meta") || "LIQUIDA",
    canal_alvo: texto(form, "canal_alvo") || "TODOS",
    regras: texto(form, "regras"),
    ativo: texto(form, "ativo") !== "false",
    regras_meta: regrasMeta,
    planos_elegiveis: ids("planos_elegiveis"),
    formas_pagamento_elegiveis: ids("formas_pagamento_elegiveis"),
  };
  const token = await tokenOuSair();
  const resposta = await chamarApi(
    id ? `/api/crm/campanhas/${id}/` : "/api/crm/campanhas/",
    { metodo: id ? "PATCH" : "POST", corpo, token, empresa: slug },
  );
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar campanha.");
  refresh();
  return { ok: true, detalhe: id ? "Campanha atualizada." : "Campanha criada." };
}

export async function excluirCampanha(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id)) return { erro: "Campanha inválida." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/campanhas/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao excluir campanha.");
  refresh();
  return { ok: true, detalhe: "Campanha excluída." };
}

export async function salvarLancamentoFinanceiro(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  const usuario = texto(form, "usuario");
  const tipo = texto(form, "tipo");
  const data = texto(form, "data");
  const valor = texto(form, "valor");
  const descricao =
    texto(form, "descricao") || (tipo === "BONUS_PREMIACAO" ? "Bônus/Premiação" : "");
  if (!SLUG_VALIDO.test(slug) || !usuario || !tipo || !data || !valor || !descricao) {
    return { erro: "Preencha colaborador, tipo, data, valor e descrição." };
  }
  const corpo = {
    usuario: Number(usuario),
    tipo,
    data,
    valor,
    descricao,
    quantidade_vendas: Number(texto(form, "quantidade_vendas") || "0"),
  };
  const token = await tokenOuSair();
  const resposta = await chamarApi(
    id ? `/api/crm/lancamentos-financeiros/${id}/` : "/api/crm/lancamentos-financeiros/",
    { metodo: id ? "PATCH" : "POST", corpo, token, empresa: slug },
  );
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar lançamento.");
  refresh();
  return { ok: true, detalhe: "Lançamento salvo." };
}

export async function excluirLancamentoFinanceiro(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id)) return { erro: "Lançamento inválido." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/lancamentos-financeiros/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao excluir lançamento.");
  refresh();
  return { ok: true, detalhe: "Lançamento excluído." };
}

/* ─── PAP logins / IA ─── */

export async function liberarPapBo(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const token = await tokenOuSair();
  const resposta = await chamarApi<{ message?: string; liberados?: number }>(
    "/api/crm/liberar-pap-bo/",
    { metodo: "POST", corpo: {}, token, empresa: slug },
  );
  if (!resposta.ok) return falhaApi(resposta, "Falha ao liberar logins PAP.");
  refresh();
  const msg =
    resposta.dados.message ||
    `Liberados: ${resposta.dados.liberados ?? 0}`;
  return { ok: true, detalhe: msg };
}

export async function salvarWhatsappIaConfig(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const bools = [
    "ia_contatos_externos_ativa",
    "ia_clientes_venda_ativa",
    "ia_vendedores_duvidas_ativa",
    "ia_boas_vindas_sugestao_ativa",
  ] as const;
  const corpo: Record<string, unknown> = {};
  for (const chave of bools) {
    corpo[chave] = marcado(form, chave);
  }
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/whatsapp-ia-config/", {
    metodo: "PATCH",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar config IA.");
  refresh();
  return { ok: true, detalhe: "Configuração de IA atualizada." };
}

export async function salvarTelefoneSemIa(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const telefone = texto(form, "telefone");
  if (!SLUG_VALIDO.test(slug) || !telefone) return { erro: "Informe o telefone." };
  const token = await tokenOuSair();
  const resposta = await chamarApi("/api/crm/whatsapp-telefones-sem-ia/", {
    metodo: "POST",
    corpo: {
      telefone,
      descricao: texto(form, "descricao"),
      motivo: texto(form, "motivo") || "CONVERSA_MANUAL",
    },
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao cadastrar telefone.");
  refresh();
  return { ok: true, detalhe: "Telefone cadastrado." };
}

export async function excluirTelefoneSemIa(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id)) return { erro: "Telefone inválido." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(`/api/crm/whatsapp-telefones-sem-ia/${id}/`, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falhaApi(resposta, "Falha ao excluir telefone.");
  refresh();
  return { ok: true, detalhe: "Telefone removido." };
}

/* ─── Calendário fiscal (DiaFiscal) ─── */

export async function salvarDiaFiscal(
  _a: EstadoGovernanca,
  form: FormData,
): Promise<EstadoGovernanca> {
  const slug = texto(form, "slug");
  const id = texto(form, "id");
  if (!SLUG_VALIDO.test(slug)) return { erro: "Empresa inválida." };
  const corpo: Record<string, unknown> = {
    data: texto(form, "data"),
    peso_venda: texto(form, "peso_venda") || "1",
    peso_instalacao: texto(form, "peso_instalacao") || "1",
    feriado: marcado(form, "feriado"),
    observacao: texto(form, "observacao"),
  };
  if (!corpo.data) return { erro: "Informe a data." };
  const token = await tokenOuSair();
  const resposta = await chamarApi(
    id ? `/api/dias-fiscais/${id}/` : "/api/dias-fiscais/",
    {
      metodo: id ? "PATCH" : "POST",
      corpo,
      token,
      empresa: slug,
    },
  );
  if (!resposta.ok) return falhaApi(resposta, "Falha ao salvar dia fiscal.");
  refresh();
  return { ok: true, detalhe: id ? "Dia atualizado." : "Dia criado." };
}
