import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";

import { renovarTokens } from "@/lib/renovacao";
import {
  COOKIE_ATIVIDADE,
  idleMs,
  lerTimestamp,
  minutosIdle,
  sessaoExpiradaPorInatividade,
} from "@/lib/sessao-inatividade";
import {
  COOKIE_ACESSO,
  COOKIE_REFRESH,
  opcoesDoCookie,
  tokenVigente,
} from "@/lib/tokens";

/**
 * Refresh explícito pedido pelo escudo. Reusa o lock de `renovarTokens`
 * e recusa a renovação quando a inatividade já estourou.
 */
export async function POST() {
  const jar = await cookies();
  const atividade = lerTimestamp(jar.get(COOKIE_ATIVIDADE)?.value);
  const limite = idleMs(minutosIdle(process.env.NEXT_PUBLIC_SESSION_IDLE_MINUTES));
  if (sessaoExpiradaPorInatividade(atividade, Date.now(), limite)) {
    return NextResponse.json({ ok: false, motivo: "inatividade" }, { status: 401 });
  }

  const refresh = jar.get(COOKIE_REFRESH)?.value;
  if (!tokenVigente(refresh)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const cabecalhos = await headers();
  const ip =
    cabecalhos.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    cabecalhos.get("x-real-ip")?.trim() ||
    undefined;
  const novos = await renovarTokens(refresh!, ip);
  if (!novos) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const resposta = NextResponse.json({ ok: true });
  resposta.cookies.set(COOKIE_ACESSO, novos.acesso, opcoesDoCookie(novos.acesso));
  resposta.cookies.set(COOKIE_REFRESH, novos.refresh, opcoesDoCookie(novos.refresh));
  return resposta;
}
