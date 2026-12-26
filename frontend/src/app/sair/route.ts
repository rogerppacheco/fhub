import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { chamarApi } from "@/lib/api";
import {
  COOKIE_ACESSO,
  COOKIE_ACESSO_PLATAFORMA,
  COOKIE_REFRESH,
  COOKIE_REFRESH_PLATAFORMA,
} from "@/lib/tokens";

async function apagarCookies() {
  const jar = await cookies();
  jar.delete(COOKIE_ACESSO);
  jar.delete(COOKIE_REFRESH);
  jar.delete(COOKIE_ACESSO_PLATAFORMA);
  jar.delete(COOKIE_REFRESH_PLATAFORMA);
  jar.delete("fhub_atividade");
}

function irParaOLogin(status: 303 | 307) {
  return new NextResponse(null, { status, headers: { Location: "/login" } });
}

export async function POST() {
  const jar = await cookies();
  const refresh = jar.get(COOKIE_REFRESH)?.value || jar.get(COOKIE_REFRESH_PLATAFORMA)?.value;
  if (refresh) {
    await chamarApi("/api/auth/logout/", { metodo: "POST", corpo: { refresh } });
  }
  await apagarCookies();
  return irParaOLogin(303);
}

export async function GET() {
  await apagarCookies();
  return irParaOLogin(307);
}
