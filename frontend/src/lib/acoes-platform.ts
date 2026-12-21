"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import { chamarApi, mensagemDeErro } from "./api";
import type { PlatformClientUser, PlatformUsagePreview } from "./platform-modelos";
import {
  COOKIE_ACESSO,
  COOKIE_ACESSO_PLATAFORMA,
  COOKIE_REFRESH,
  COOKIE_REFRESH_PLATAFORMA,
  opcoesDoCookie,
} from "./tokens";

export type ResultadoAcao = {
  ok?: boolean;
  erro?: string;
  mensagem?: string;
  aviso?: string;
  acessoInicial?: { username: string; senha: string };
  checkoutUrl?: string;
  invoiceUrl?: string;
  invoicePdf?: string;
  senhaTemporaria?: { username: string; senha: string };
  usuarios?: PlatformClientUser[];
  usagePreview?: PlatformUsagePreview;
};

async function tokenObrigatorio(): Promise<string> {
  const token = (await cookies()).get(COOKIE_ACESSO)?.value;
  if (!token) redirect("/sair");
  return token;
}

export async function criarTenantPlataforma(dados: {
  nome: string;
  slug: string;
  cnpj?: string;
  email_financeiro?: string;
  assinatura_status?: string;
  assinatura_plano?: number;
  dias_carencia?: number;
}): Promise<ResultadoAcao> {
  const res = await chamarApi<{
    acesso_inicial?: { username: string; senha: string };
    stripe_warning?: string;
  }>("/api/platform/tenants/", {
    metodo: "POST",
    corpo: dados,
    token: await tokenObrigatorio(),
  });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível criar a empresa." };
  }
  revalidatePath("/platform");
  revalidatePath("/platform/tenants");
  return {
    ok: true,
    mensagem: "Empresa criada com sucesso.",
    aviso: res.dados.stripe_warning,
    acessoInicial: res.dados.acesso_inicial,
  };
}

export async function atualizarTenantPlataforma(
  slug: string,
  dados: Record<string, unknown>,
): Promise<ResultadoAcao> {
  const res = await chamarApi<{ stripe_warning?: string }>(
    `/api/platform/tenants/${encodeURIComponent(slug)}/`,
    {
      metodo: "PATCH",
      corpo: dados,
      token: await tokenObrigatorio(),
    },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível atualizar a empresa." };
  }
  revalidatePath("/platform");
  revalidatePath("/platform/tenants");
  revalidatePath("/platform/billing");
  return {
    ok: true,
    mensagem: "Empresa atualizada.",
    aviso: res.dados.stripe_warning,
  };
}

export async function alterarStatusTenantPlataforma(
  slug: string,
  acao: "suspend" | "activate" | "cancel",
): Promise<ResultadoAcao> {
  const res = await chamarApi(`/api/platform/tenants/${encodeURIComponent(slug)}/${acao}/`, {
    metodo: "POST",
    corpo: {},
    token: await tokenObrigatorio(),
  });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível alterar o status." };
  }
  revalidatePath("/platform");
  revalidatePath("/platform/tenants");
  return { ok: true, mensagem: "Status atualizado com sucesso." };
}

export async function listarUsuariosDoTenant(slug: string): Promise<ResultadoAcao> {
  const res = await chamarApi<PlatformClientUser[]>(
    `/api/platform/tenants/${encodeURIComponent(slug)}/users/`,
    { token: await tokenObrigatorio() },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível carregar os usuários." };
  }
  return { ok: true, usuarios: res.dados };
}

export async function resetarSenhaUsuarioTenant(
  slug: string,
  userId: number,
): Promise<ResultadoAcao> {
  const res = await chamarApi<{ username: string; senha_temporaria: string }>(
    `/api/platform/tenants/${encodeURIComponent(slug)}/users/${userId}/reset-password/`,
    { metodo: "POST", corpo: {}, token: await tokenObrigatorio() },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível resetar a senha." };
  }
  return {
    ok: true,
    senhaTemporaria: { username: res.dados.username, senha: res.dados.senha_temporaria },
  };
}

export async function desbloquearUsuarioTenant(
  slug: string,
  userId: number,
): Promise<ResultadoAcao> {
  const res = await chamarApi(
    `/api/platform/tenants/${encodeURIComponent(slug)}/users/${userId}/unlock/`,
    { metodo: "POST", corpo: {}, token: await tokenObrigatorio() },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível desbloquear o usuário." };
  }
  return { ok: true, mensagem: "Usuário desbloqueado." };
}

export async function iniciarImpersonation(slug: string, motivo = ""): Promise<ResultadoAcao> {
  const jar = await cookies();
  const acessoOriginal = jar.get(COOKIE_ACESSO)?.value;
  const refreshOriginal = jar.get(COOKIE_REFRESH)?.value;
  if (!acessoOriginal) redirect("/sair");

  const res = await chamarApi<{ access: string; expires_in: number }>(
    "/api/platform/impersonation/start/",
    {
      metodo: "POST",
      corpo: { tenant_slug: slug, motivo },
      token: acessoOriginal,
    },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível iniciar o acesso assistido." };
  }

  // Preserva sessão original da plataforma em cookies httpOnly separados.
  jar.set(COOKIE_ACESSO_PLATAFORMA, acessoOriginal, opcoesDoCookie(acessoOriginal));
  if (refreshOriginal) {
    jar.set(COOKIE_REFRESH_PLATAFORMA, refreshOriginal, opcoesDoCookie(refreshOriginal));
  }
  // Ativa o JWT temporário de 30 min sem refresh token.
  jar.set(COOKIE_ACESSO, res.dados.access, opcoesDoCookie(res.dados.access));
  jar.delete(COOKIE_REFRESH);

  redirect(`/t/${slug}`);
}

export async function encerrarImpersonation(): Promise<void> {
  const jar = await cookies();
  const tokenAtual = jar.get(COOKIE_ACESSO)?.value;
  const acessoOriginal = jar.get(COOKIE_ACESSO_PLATAFORMA)?.value;
  const refreshOriginal = jar.get(COOKIE_REFRESH_PLATAFORMA)?.value;

  if (tokenAtual) {
    await chamarApi("/api/platform/impersonation/end/", {
      metodo: "POST",
      corpo: {},
      token: tokenAtual,
    });
  }

  if (acessoOriginal) {
    jar.set(COOKIE_ACESSO, acessoOriginal, opcoesDoCookie(acessoOriginal));
  } else {
    jar.delete(COOKIE_ACESSO);
  }
  if (refreshOriginal) {
    jar.set(COOKIE_REFRESH, refreshOriginal, opcoesDoCookie(refreshOriginal));
  } else {
    jar.delete(COOKIE_REFRESH);
  }
  jar.delete(COOKIE_ACESSO_PLATAFORMA);
  jar.delete(COOKIE_REFRESH_PLATAFORMA);

  redirect("/platform/tenants");
}

export async function criarUsuarioEquipePlataforma(dados: {
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  platform_role: "PLATFORM_ADMIN" | "PLATFORM_SUPPORT";
  password?: string;
}): Promise<ResultadoAcao> {
  const res = await chamarApi<{
    usuario: { username: string };
    senha_temporaria?: string;
  }>("/api/platform/team/", {
    metodo: "POST",
    corpo: dados,
    token: await tokenObrigatorio(),
  });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível criar o usuário." };
  }
  revalidatePath("/platform/team");
  return {
    ok: true,
    mensagem: "Usuário da plataforma criado.",
    senhaTemporaria: res.dados.senha_temporaria
      ? { username: res.dados.usuario.username, senha: res.dados.senha_temporaria }
      : undefined,
  };
}

export async function promoverUsuarioEquipePlataforma(dados: {
  username?: string;
  email?: string;
  platform_role: "PLATFORM_ADMIN" | "PLATFORM_SUPPORT";
  desvincular_empresa: boolean;
}): Promise<ResultadoAcao> {
  const res = await chamarApi<{
    usuario: { username: string; platform_role: string };
  }>("/api/platform/team/promote/", {
    metodo: "POST",
    corpo: dados,
    token: await tokenObrigatorio(),
  });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível promover o usuário." };
  }
  revalidatePath("/platform/team");
  return {
    ok: true,
    mensagem: `Usuário ${res.dados.usuario.username} promovido para ${res.dados.usuario.platform_role}.`,
  };
}

export async function atualizarUsuarioEquipePlataforma(
  id: number,
  dados: Record<string, unknown>,
): Promise<ResultadoAcao> {
  const res = await chamarApi(`/api/platform/team/${id}/`, {
    metodo: "PATCH",
    corpo: dados,
    token: await tokenObrigatorio(),
  });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível atualizar o usuário." };
  }
  revalidatePath("/platform/team");
  return { ok: true, mensagem: "Usuário atualizado." };
}

export async function salvarPlanoPlataforma(
  planoId: number | null,
  dados: Record<string, unknown>,
): Promise<ResultadoAcao> {
  const url = planoId ? `/api/platform/plans/${planoId}/` : "/api/platform/plans/";
  const res = await chamarApi<{ stripe_warning?: string }>(url, {
    metodo: planoId ? "PATCH" : "POST",
    corpo: dados,
    token: await tokenObrigatorio(),
  });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível salvar o plano." };
  }
  revalidatePath("/platform/billing");
  revalidatePath("/platform/tenants");
  return {
    ok: true,
    mensagem: "Plano salvo com sucesso.",
    aviso: res.dados.stripe_warning,
  };
}

export async function sincronizarPlanoStripe(planoId: number): Promise<ResultadoAcao> {
  const res = await chamarApi(`/api/platform/plans/${planoId}/sync-stripe/`, {
    metodo: "POST",
    corpo: {},
    token: await tokenObrigatorio(),
  });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível sincronizar o plano na Stripe." };
  }
  revalidatePath("/platform/billing");
  revalidatePath("/platform/tenants");
  return { ok: true, mensagem: "Plano sincronizado com a Stripe." };
}

export async function gerarLinkCheckoutTenant(
  slug: string,
  planoId?: number,
): Promise<ResultadoAcao> {
  const res = await chamarApi<{ session_id: string; checkout_url: string }>(
    `/api/platform/billing/tenants/${encodeURIComponent(slug)}/checkout-link/`,
    {
      metodo: "POST",
      corpo: planoId ? { plano_id: planoId } : {},
      token: await tokenObrigatorio(),
    },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível gerar o link de checkout." };
  }
  return { ok: true, checkoutUrl: res.dados.checkout_url };
}

export async function criarAssinaturaFaturaTenant(
  slug: string,
  dados: { plano_id?: number; dias_vencimento?: number },
): Promise<ResultadoAcao> {
  const res = await chamarApi<{
    subscription_id: string;
    hosted_invoice_url?: string;
    invoice_pdf?: string;
  }>(`/api/platform/billing/tenants/${encodeURIComponent(slug)}/invoice-subscription/`, {
    metodo: "POST",
    corpo: dados,
    token: await tokenObrigatorio(),
  });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return {
      erro: mensagemDeErro(res.dados) ?? "Não foi possível criar a assinatura por fatura/boleto.",
    };
  }
  revalidatePath("/platform");
  revalidatePath("/platform/tenants");
  revalidatePath("/platform/billing");
  return {
    ok: true,
    mensagem: "Assinatura por fatura criada e enviada para o e-mail financeiro.",
    invoiceUrl: res.dados.hosted_invoice_url,
    invoicePdf: res.dados.invoice_pdf,
  };
}

export async function criarCobrancaAvulsaTenant(
  slug: string,
  dados: { descricao: string; valor: string; dias_vencimento?: number },
): Promise<ResultadoAcao> {
  const res = await chamarApi<{
    invoice_id: string;
    hosted_invoice_url?: string;
    invoice_pdf?: string;
  }>(`/api/platform/billing/tenants/${encodeURIComponent(slug)}/one-time-charge/`, {
    metodo: "POST",
    corpo: dados,
    token: await tokenObrigatorio(),
  });
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return { erro: mensagemDeErro(res.dados) ?? "Não foi possível emitir a cobrança avulsa." };
  }
  revalidatePath("/platform");
  revalidatePath("/platform/billing");
  return {
    ok: true,
    mensagem: "Cobrança avulsa emitida e enviada para o e-mail financeiro.",
    invoiceUrl: res.dados.hosted_invoice_url,
    invoicePdf: res.dados.invoice_pdf,
  };
}

export async function carregarPreviaConsumoTenant(slug: string): Promise<ResultadoAcao> {
  const res = await chamarApi<PlatformUsagePreview>(
    `/api/platform/billing/tenants/${encodeURIComponent(slug)}/usage-preview/`,
    { token: await tokenObrigatorio() },
  );
  if (res.status === 401) redirect("/sair");
  if (!res.ok) {
    return {
      erro: mensagemDeErro(res.dados) ?? "Não foi possível carregar a prévia de consumo.",
    };
  }
  return { ok: true, usagePreview: res.dados };
}
