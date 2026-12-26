"use client";

import {
  CANAL_SESSAO,
  CHAVE_ATIVIDADE,
  COOKIE_ATIVIDADE,
  EVENTO_POLLING_RETOMADO,
  atividadeMaisRecente,
  idleMs,
  lerTimestamp,
  minutosIdle,
} from "@/lib/sessao-inatividade";

type MensagemSessao =
  | { tipo: "atividade"; em: number }
  | { tipo: "logout" };

let chamadaAtiva = false;
let uploadEmAndamento = false;
let pollingPausado = false;
const ouvintesPausa = new Set<() => void>();

export function chamadaWebRtcAtiva(): boolean {
  return chamadaAtiva;
}

export function marcarChamadaWebRtc(ativa: boolean): void {
  chamadaAtiva = ativa;
}

export function uploadEstaEmAndamento(): boolean {
  return uploadEmAndamento;
}

export function marcarUploadEmAndamento(ativo: boolean): void {
  uploadEmAndamento = ativo;
}

export function pollingEstaPausado(): boolean {
  return pollingPausado;
}

export function definirPollingPausado(pausado: boolean): void {
  if (pollingPausado === pausado) return;
  pollingPausado = pausado;
  ouvintesPausa.forEach((ouvinte) => ouvinte());
}

export function assinarPausaPolling(ouvinte: () => void): () => void {
  ouvintesPausa.add(ouvinte);
  return () => {
    ouvintesPausa.delete(ouvinte);
  };
}

export function lerAtividadeLocal(): number | null {
  try {
    return lerTimestamp(window.localStorage.getItem(CHAVE_ATIVIDADE));
  } catch {
    return null;
  }
}

function atributosCookieAtividade(): string {
  const seguro = window.location.protocol === "https:" ? "; Secure" : "";
  return `Path=/; SameSite=Lax${seguro}`;
}

function gravarCookieAtividade(em: number): void {
  const maxAge = Math.ceil(idleMs(minutosIdle(process.env.NEXT_PUBLIC_SESSION_IDLE_MINUTES)) / 1000);
  document.cookie = `${COOKIE_ATIVIDADE}=${em}; ${atributosCookieAtividade()}; Max-Age=${maxAge}`;
}

export function gravarAtividade(em: number): void {
  try {
    window.localStorage.setItem(CHAVE_ATIVIDADE, String(em));
  } catch {
    /* armazenamento indisponível: o cookie ainda segura o refresh no servidor */
  }
  gravarCookieAtividade(em);
}

export function limparAtividadeLocal(): void {
  try {
    window.localStorage.removeItem(CHAVE_ATIVIDADE);
  } catch {
    /* ignore */
  }
  document.cookie = `${COOKIE_ATIVIDADE}=; ${atributosCookieAtividade()}; Max-Age=0`;
}

export function publicarSessao(mensagem: MensagemSessao): void {
  try {
    const canal = new BroadcastChannel(CANAL_SESSAO);
    canal.postMessage(mensagem);
    canal.close();
  } catch {
    /* BroadcastChannel ausente: o evento storage cobre a outra aba */
  }
}

export function lerAtividadeSincronizada(atual: number): number {
  return atividadeMaisRecente(atual, lerAtividadeLocal());
}

export function emitirRetomadaPolling(): void {
  window.dispatchEvent(new Event(EVENTO_POLLING_RETOMADO));
}

let renovacaoEmVoo: Promise<boolean> | null = null;

/** Um único refresh de sessão por vez. Compara só o resultado, nunca igualdade de relógio. */
export function renovarSessaoUmaVez(): Promise<boolean> {
  if (renovacaoEmVoo) return renovacaoEmVoo;
  renovacaoEmVoo = fetch("/api/sessao/renovar", {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
  })
    .then((resposta) => resposta.ok)
    .catch(() => false)
    .finally(() => {
      renovacaoEmVoo = null;
    });
  return renovacaoEmVoo;
}
