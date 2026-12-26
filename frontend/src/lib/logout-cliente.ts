"use client";

import { limparAtividadeLocal, publicarSessao } from "@/lib/sessao-cliente";

let saidaEmCurso: Promise<void> | null = null;

/**
 * Único logout do navegador.
 *
 * Chama `/sair`, que apaga os cookies httpOnly e avisa a API. O destino fica
 * a cargo de quem chamou, para o login poder mostrar o motivo.
 */
export function encerrarSessao(opcoes?: { avisarOutrasAbas?: boolean }): Promise<void> {
  if (saidaEmCurso) return saidaEmCurso;
  if (opcoes?.avisarOutrasAbas !== false) {
    publicarSessao({ tipo: "logout" });
  }
  limparAtividadeLocal();
  saidaEmCurso = fetch("/sair", {
    method: "POST",
    credentials: "same-origin",
    redirect: "manual",
  })
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      saidaEmCurso = null;
    });
  return saidaEmCurso;
}
