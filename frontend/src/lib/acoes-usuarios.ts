"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";
import type { EstadoDoUsuario } from "./usuarios-modelos";

const ERRO_DE_COMUNICACAO =
  "Não foi possível falar com o servidor agora. Tente novamente em instantes.";
const ERRO_INESPERADO = "Não foi possível concluir. Atualize a página e tente novamente.";

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;
const ID_VALIDO = /^[1-9]\d*$/;

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

function marcado(formulario: FormData, nome: string) {
  return texto(formulario, nome) === "1" || formulario.get(nome) === "on";
}

function opcionalNumero(valor: string) {
  if (!valor) return null;
  const n = Number(valor);
  return Number.isFinite(n) ? n : null;
}

function falha(
  resposta: RespostaDaApi<unknown>,
  campos: string[],
): Pick<EstadoDoUsuario, "erro" | "erros"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "A assinatura desta empresa não está ativa. As alterações estão bloqueadas." };
  }
  if (resposta.status === 403) {
    return { erro: "Você não tem permissão para gerenciar usuários nesta empresa." };
  }
  if (resposta.status === 404) {
    return { erro: "Este usuário não existe mais. Atualize a página." };
  }
  if (resposta.status !== 400) return { erro: ERRO_DE_COMUNICACAO };

  const erros: Record<string, string> = {};
  let geral: string | undefined;
  const { dados } = resposta;
  if (typeof dados === "object" && dados !== null && !Array.isArray(dados)) {
    for (const [campo, valor] of Object.entries(dados)) {
      const mensagem = mensagemDeErro(valor);
      if (!mensagem) continue;
      if (campos.includes(campo)) erros[campo] = mensagem;
      else geral ??= mensagem;
    }
  } else {
    geral = mensagemDeErro(dados) ?? undefined;
  }
  if (!geral && Object.keys(erros).length === 0) geral = ERRO_INESPERADO;
  return { erro: geral, erros };
}

const CAMPOS_BOOL = [
  "is_active",
  "is_staff",
  "participa_controle_presenca",
  "vendedor_solo",
  "recebe_selfie_presenca",
  "autorizar_venda_sem_auditoria",
  "autorizar_venda_automatica",
  "autorizar_analise_credito_wpp",
  "autorizar_inclusao_wpp",
  "autorizado_chamar_no_bot",
  "login_pap_disponivel_para_automacao",
  "pap_automacao_vender",
  "pap_automacao_credito",
  "pap_automacao_pedido",
  "pap_automacao_status",
  "autorizar_historico_pap",
  "pode_gestao_acessos",
  "pode_importar_nio_terceiros",
  "brpronto_disponivel_para_automacao",
  "autorizar_consulta_bio_wpp",
  "recebe_adiantamento_cnpj",
  "recebe_adiantamento_sabado",
  "obriga_troca_senha",
] as const;

export async function salvarUsuario(
  _anterior: EstadoDoUsuario,
  formulario: FormData,
): Promise<EstadoDoUsuario> {
  const valores: Record<string, string> = {
    username: texto(formulario, "username"),
    first_name: texto(formulario, "first_name"),
    last_name: texto(formulario, "last_name"),
    email: texto(formulario, "email"),
    password: texto(formulario, "password"),
    cpf: texto(formulario, "cpf"),
    canal: texto(formulario, "canal"),
    cluster: texto(formulario, "cluster"),
    perfil: texto(formulario, "perfil"),
    supervisor: texto(formulario, "supervisor"),
    chave_pix: texto(formulario, "chave_pix"),
    nome_da_conta: texto(formulario, "nome_da_conta"),
    valor_almoco: texto(formulario, "valor_almoco"),
    valor_passagem: texto(formulario, "valor_passagem"),
    valor_ajuda_custo_mensal: texto(formulario, "valor_ajuda_custo_mensal"),
    meta_comissao: texto(formulario, "meta_comissao"),
    desconto_boleto: texto(formulario, "desconto_boleto"),
    desconto_inclusao_viabilidade: texto(formulario, "desconto_inclusao_viabilidade"),
    desconto_instalacao_antecipada: texto(formulario, "desconto_instalacao_antecipada"),
    desconto_inss_fixo: texto(formulario, "desconto_inss_fixo"),
    adiantamento_cnpj: texto(formulario, "adiantamento_cnpj"),
    matricula_pap: texto(formulario, "matricula_pap"),
    senha_pap: texto(formulario, "senha_pap"),
    brpronto_login: texto(formulario, "brpronto_login"),
    brpronto_senha: texto(formulario, "brpronto_senha"),
    brpronto_dominio: texto(formulario, "brpronto_dominio"),
    tel_whatsapp: texto(formulario, "tel_whatsapp"),
    tel_whatsapp_2: texto(formulario, "tel_whatsapp_2"),
    tel_whatsapp_3: texto(formulario, "tel_whatsapp_3"),
  };
  for (const b of CAMPOS_BOOL) {
    valores[b] = marcado(formulario, b) ? "1" : "0";
  }

  const slug = texto(formulario, "slug");
  const id = texto(formulario, "id");
  if (!SLUG_VALIDO.test(slug) || (id !== "" && !ID_VALIDO.test(id))) {
    return { erro: ERRO_INESPERADO, valores };
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const corpo: Record<string, unknown> = {
    username: valores.username,
    first_name: valores.first_name,
    last_name: valores.last_name,
    email: valores.email || null,
    cpf: valores.cpf || null,
    canal: valores.canal || null,
    cluster: valores.cluster || null,
    chave_pix: valores.chave_pix || "",
    nome_da_conta: valores.nome_da_conta || "",
    matricula_pap: valores.matricula_pap || "",
    brpronto_login: valores.brpronto_login || "",
    brpronto_dominio: valores.brpronto_dominio || "",
    tel_whatsapp: valores.tel_whatsapp || "",
    tel_whatsapp_2: valores.tel_whatsapp_2 || "",
    tel_whatsapp_3: valores.tel_whatsapp_3 || "",
  };

  for (const b of CAMPOS_BOOL) {
    corpo[b] = valores[b] === "1";
  }

  if (valores.perfil) corpo.perfil = Number(valores.perfil);
  else corpo.perfil = null;
  if (valores.supervisor) corpo.supervisor = Number(valores.supervisor);
  else corpo.supervisor = null;

  for (const campo of [
    "valor_almoco",
    "valor_passagem",
    "valor_ajuda_custo_mensal",
    "desconto_boleto",
    "desconto_inclusao_viabilidade",
    "desconto_instalacao_antecipada",
    "desconto_inss_fixo",
    "adiantamento_cnpj",
  ] as const) {
    if (valores[campo] !== "") corpo[campo] = valores[campo].replace(",", ".");
  }
  const meta = opcionalNumero(valores.meta_comissao);
  if (meta !== null) corpo.meta_comissao = meta;

  const groups = formulario
    .getAll("groups")
    .map((v) => Number(String(v)))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (formulario.has("groups")) corpo.groups = groups;

  const operadoras = formulario
    .getAll("operadoras_permitidas")
    .map((v) => Number(String(v)))
    .filter((n) => Number.isFinite(n) && n > 0);
  if (formulario.has("operadoras_permitidas")) {
    corpo.operadoras_permitidas = operadoras;
  }

  if (!id) {
    if (!valores.password) {
      return {
        erro: undefined,
        erros: { password: "Informe uma senha inicial." },
        valores,
      };
    }
    corpo.password = valores.password;
  } else if (valores.password) {
    corpo.password = valores.password;
  }
  if (valores.senha_pap) corpo.senha_pap = valores.senha_pap;
  if (valores.brpronto_senha) corpo.brpronto_senha = valores.brpronto_senha;

  const resposta = await chamarApi(`/api/usuarios/${id ? `${id}/` : ""}`, {
    metodo: id ? "PATCH" : "POST",
    corpo,
    token,
    empresa: slug,
  });
  if (!resposta.ok) return { ...falha(resposta, Object.keys(valores)), valores };

  refresh();
  return { ok: true };
}

export async function reativarUsuario(
  _anterior: EstadoDoUsuario,
  formulario: FormData,
): Promise<EstadoDoUsuario> {
  const slug = texto(formulario, "slug");
  const id = texto(formulario, "id");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id)) return { erro: ERRO_INESPERADO };
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  const resposta = await chamarApi(`/api/usuarios/${id}/reativar/`, {
    metodo: "PUT",
    corpo: {},
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta, []);
  refresh();
  return { ok: true };
}

export async function excluirUsuario(
  _anterior: EstadoDoUsuario,
  formulario: FormData,
): Promise<EstadoDoUsuario> {
  const slug = texto(formulario, "slug");
  const id = texto(formulario, "id");
  if (!SLUG_VALIDO.test(slug) || !ID_VALIDO.test(id)) return { erro: ERRO_INESPERADO };
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  const definitivo = marcado(formulario, "definitivo");
  const caminho = definitivo
    ? `/api/usuarios/${id}/excluir-definitivo/`
    : `/api/usuarios/${id}/`;
  const resposta = await chamarApi(caminho, {
    metodo: "DELETE",
    token,
    empresa: slug,
  });
  if (!resposta.ok) return falha(resposta, []);
  refresh();
  return { ok: true };
}
