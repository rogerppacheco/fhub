"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import { COOKIE_ACESSO } from "./tokens";

export type ResultadoBilling = {
  ok?: boolean;
  erro?: string;
  url?: string;
};

async function tokenObrigatorio(): Promise<string> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function iniciarCheckoutPlano(
  slug: string,
  planoId: number,
): Promise<ResultadoBilling> {
  const res = await chamarApi<{ session_id: string; checkout_url: string }>(
    "/api/billing/checkout/",
    {
      metodo: "POST",
      corpo: { plano_id: planoId },
      token: await tokenObrigatorio(),
      empresa: slug,
    },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return {
      erro: mensagemDeErro(res.dados) ?? "Não foi possível abrir o checkout da Stripe.",
    };
  }
  return { ok: true, url: res.dados.checkout_url };
}

export async function abrirPortalBilling(slug: string): Promise<ResultadoBilling> {
  const res = await chamarApi<{ portal_id: string; portal_url: string }>(
    "/api/billing/portal/",
    {
      metodo: "POST",
      corpo: {},
      token: await tokenObrigatorio(),
      empresa: slug,
    },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return {
      erro: mensagemDeErro(res.dados) ?? "Não foi possível abrir o portal de faturas da Stripe.",
    };
  }
  return { ok: true, url: res.dados.portal_url };
}
