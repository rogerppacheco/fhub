"use server";

import { refresh } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro, type RespostaDaApi } from "./api";
import { COOKIE_ACESSO } from "./tokens";
import type { EstadoDoEnvio } from "./whatsapp-modelos";

const ERRO_DE_COMUNICACAO =
  "Não foi possível falar com o servidor agora. Tente novamente em instantes.";
const ERRO_INESPERADO = "Não foi possível concluir. Atualize a página e tente novamente.";

const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]*$/;
const TELEFONE_VALIDO = /^\d{8,15}$/;

function texto(formulario: FormData, nome: string) {
  return String(formulario.get(nome) ?? "").trim();
}

function falhaEnvio(resposta: RespostaDaApi<unknown>): Pick<EstadoDoEnvio, "erro" | "erros"> {
  if (resposta.status === 401) redirect("/sair");
  if (resposta.status === 402) {
    return { erro: "A assinatura desta empresa não está ativa. As alterações estão bloqueadas." };
  }
  if (resposta.status === 403) {
    return { erro: "Você não tem permissão para atender conversas nesta empresa." };
  }
  if (resposta.status === 404) {
    return { erro: "Esta conversa não existe mais. Volte à lista e atualize." };
  }
  if (resposta.status === 409) {
    const detalhe = mensagemDeErro(resposta.dados);
    return {
      erro:
        detalhe ||
        "A janela de 24 horas está fechada. Envie um template aprovado para retomar o contato.",
    };
  }
  if (resposta.status === 503) {
    return { erro: "O canal oficial do WhatsApp não está disponível no momento." };
  }
  if (resposta.status === 502) {
    return { erro: "A mensagem não foi entregue pelo WhatsApp. Tente novamente." };
  }
  if (resposta.status === 400) {
    const erros: Record<string, string> = {};
    let geral: string | undefined;
    const { dados } = resposta;
    if (typeof dados === "object" && dados !== null && !Array.isArray(dados)) {
      for (const [campo, valor] of Object.entries(dados)) {
        const mensagem = mensagemDeErro(valor);
        if (!mensagem) continue;
        if (campo === "texto" || campo === "detail") {
          if (campo === "texto") erros.texto = mensagem;
          else geral ??= mensagem;
        } else geral ??= mensagem;
      }
    } else {
      geral = mensagemDeErro(dados) ?? undefined;
    }
    if (!geral && Object.keys(erros).length === 0) geral = ERRO_INESPERADO;
    return { erro: geral, erros };
  }
  return { erro: ERRO_DE_COMUNICACAO };
}

export async function enviarTextoWhatsapp(
  _anterior: EstadoDoEnvio,
  formulario: FormData,
): Promise<EstadoDoEnvio> {
  const valores = { texto: texto(formulario, "texto") };
  const slug = texto(formulario, "slug");
  const telefone = texto(formulario, "telefone").replace(/\D/g, "");
  if (!SLUG_VALIDO.test(slug) || !TELEFONE_VALIDO.test(telefone)) {
    return { erro: ERRO_INESPERADO, valores };
  }
  if (!valores.texto) {
    return { erros: { texto: "Digite a mensagem." }, valores };
  }

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi(
    `/api/crm/atendimento-whatsapp/conversas/${encodeURIComponent(telefone)}/responder/`,
    {
      metodo: "POST",
      corpo: { texto: valores.texto },
      token,
      empresa: slug,
    },
  );
  if (!resposta.ok) return { ...falhaEnvio(resposta), valores };

  refresh();
  return { ok: true };
}

export async function assumirConversa(slug: string, telefone: string) {
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const tel = telefone.replace(/\D/g, "");
  if (!TELEFONE_VALIDO.test(tel)) return { erro: ERRO_INESPERADO };

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi(
    `/api/crm/atendimento-whatsapp/conversas/${encodeURIComponent(tel)}/assumir/`,
    { metodo: "POST", corpo: {}, token, empresa: slug },
  );
  if (!resposta.ok) return falhaEnvio(resposta);

  refresh();
  return { ok: true as const };
}

export async function encerrarConversa(slug: string, telefone: string) {
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const tel = telefone.replace(/\D/g, "");
  if (!TELEFONE_VALIDO.test(tel)) return { erro: ERRO_INESPERADO };

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi(
    `/api/crm/atendimento-whatsapp/conversas/${encodeURIComponent(tel)}/encerrar/`,
    { metodo: "POST", corpo: {}, token, empresa: slug },
  );
  if (!resposta.ok) return falhaEnvio(resposta);

  refresh();
  return { ok: true as const };
}

export async function liberarConversa(slug: string, telefone: string) {
  if (!SLUG_VALIDO.test(slug)) return { erro: ERRO_INESPERADO };
  const tel = telefone.replace(/\D/g, "");
  if (!TELEFONE_VALIDO.test(tel)) return { erro: ERRO_INESPERADO };

  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");

  const resposta = await chamarApi(
    `/api/crm/atendimento-whatsapp/conversas/${encodeURIComponent(tel)}/liberar/`,
    { metodo: "POST", corpo: {}, token, empresa: slug },
  );
  if (!resposta.ok) return falhaEnvio(resposta);

  refresh();
  return { ok: true as const };
}
