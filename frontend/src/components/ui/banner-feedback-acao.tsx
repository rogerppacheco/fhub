"use client";

import { CheckCircle2, CircleAlert, X } from "lucide-react";
import { useState } from "react";

type EstadoAcao = {
  ok?: boolean;
  erro?: string;
  detalhe?: string;
};

/**
 * Banner dispensável para exibir retorno de Server Actions (erro ou sucesso),
 * com contraste WCAG AA nos modos Claro e Escuro.
 */
export function BannerFeedbackAcao({
  estado,
  mensagemSucessoPadrao = "Operação concluída com sucesso.",
}: {
  estado: EstadoAcao;
  mensagemSucessoPadrao?: string;
}) {
  const [dispensadoPara, setDispensadoPara] = useState<EstadoAcao | null>(null);

  const dispensado = dispensadoPara === estado;
  const temErro = Boolean(estado.erro);
  const temSucesso = Boolean(estado.ok);

  if (dispensado || (!temErro && !temSucesso)) return null;

  if (temErro) {
    return (
      <div
        role="alert"
        className="flex items-start justify-between gap-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-100"
      >
        <span className="flex items-start gap-2">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{estado.erro}</span>
        </span>
        <button
          type="button"
          onClick={() => setDispensadoPara(estado)}
          aria-label="Dispensar mensagem"
          className="rounded p-0.5 opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 dark:focus-visible:ring-red-400"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div
      role="status"
      className="flex items-start justify-between gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-sm text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-100"
    >
      <span className="flex items-start gap-2">
        <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <span>{estado.detalhe || mensagemSucessoPadrao}</span>
      </span>
      <button
        type="button"
        onClick={() => setDispensadoPara(estado)}
        aria-label="Dispensar mensagem"
        className="rounded p-0.5 opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:focus-visible:ring-emerald-400"
      >
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
  );
}
