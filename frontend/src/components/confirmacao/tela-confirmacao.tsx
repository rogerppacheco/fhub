"use client";

import { useState } from "react";

export type ConfirmacaoPublica = {
  protocolo: string;
  nome_empresa: string;
  resumo_exibicao: { plano?: string; valor?: string; endereco_parcial?: string };
  status: string;
  expira_em: string;
};

type Props = {
  dados: ConfirmacaoPublica | null;
  erroInicial?: string;
  aoResponder?: (acao: "CONFIRMAR" | "RECUSAR", motivo?: string) => Promise<{ status: number; protocolo?: string; detail?: string }>;
};

function prazo(iso: string): string {
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return "";
  return data.toLocaleString("pt-BR");
}

export function TelaConfirmacao({ dados, erroInicial = "", aoResponder }: Props) {
  const [erro, setErro] = useState(erroInicial);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [final, setFinal] = useState<{ status: string; protocolo: string } | null>(
    dados && dados.status !== "PENDENTE" ? { status: dados.status, protocolo: dados.protocolo } : null,
  );

  const responder = async (acao: "CONFIRMAR" | "RECUSAR") => {
    if (!aoResponder) return;
    setEnviando(true);
    setErro("");
    const resultado = await aoResponder(acao, acao === "RECUSAR" ? motivo : undefined);
    setEnviando(false);
    if (resultado.status === 200 && resultado.protocolo) {
      setFinal({ status: acao === "CONFIRMAR" ? "CONFIRMADO" : "RECUSADO", protocolo: resultado.protocolo });
      return;
    }
    if (resultado.status === 409) setErro("Este link já foi respondido.");
    else if (resultado.status === 410) setErro("Este link expirou.");
    else setErro(resultado.detail || "Não foi possível registrar a resposta.");
  };

  return (
    <main className="min-h-dvh bg-[#F8FAFC] px-4 py-8 font-[family-name:var(--font-inter)] text-slate-900">
      <section className="mx-auto w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        {!dados ? (
          <p className="text-sm text-slate-700">{erro || "Link não encontrado."}</p>
        ) : final ? (
          <div>
            <h1 className="text-lg font-semibold">
              {final.status === "CONFIRMADO"
                ? "Pedido confirmado"
                : final.status === "RECUSADO"
                  ? "Ajuste solicitado"
                  : final.status === "EXPIRADO"
                    ? "Link expirado"
                    : "Confirmação"}
            </h1>
            <p className="mt-2 text-sm text-slate-700">Protocolo {final.protocolo}</p>
          </div>
        ) : (
          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">{dados.nome_empresa}</p>
            <h1 className="mt-1 text-lg font-semibold">Confirme o pedido</h1>
            <p className="mt-1 text-sm text-slate-600">Protocolo {dados.protocolo}</p>
            <dl className="mt-4 space-y-2 text-sm">
              {dados.resumo_exibicao.plano ? (
                <div>
                  <dt className="text-slate-500">Plano</dt>
                  <dd>{dados.resumo_exibicao.plano}</dd>
                </div>
              ) : null}
              {dados.resumo_exibicao.valor ? (
                <div>
                  <dt className="text-slate-500">Valor</dt>
                  <dd>{dados.resumo_exibicao.valor}</dd>
                </div>
              ) : null}
              {dados.resumo_exibicao.endereco_parcial ? (
                <div>
                  <dt className="text-slate-500">Endereço</dt>
                  <dd>{dados.resumo_exibicao.endereco_parcial}</dd>
                </div>
              ) : null}
            </dl>
            <p className="mt-3 text-xs text-slate-500">Válido até {prazo(dados.expira_em)}</p>
            {dados.status === "EXPIRADO" ? (
              <p className="mt-4 text-sm text-slate-700">Este link expirou.</p>
            ) : (
              <div className="mt-5 space-y-3">
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => void responder("CONFIRMAR")}
                  className="h-12 w-full rounded-xl bg-slate-900 text-sm font-medium text-white disabled:opacity-50"
                >
                  Confirmar pedido
                </button>
                <label className="block text-xs text-slate-600">
                  Motivo do ajuste
                  <textarea
                    value={motivo}
                    onChange={(evento) => setMotivo(evento.target.value)}
                    className="mt-1 min-h-20 w-full rounded-lg border border-slate-300 p-2 text-sm"
                  />
                </label>
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => void responder("RECUSAR")}
                  className="h-12 w-full rounded-xl border border-slate-300 text-sm font-medium text-slate-800 disabled:opacity-50"
                >
                  Recusar / Solicitar ajuste
                </button>
              </div>
            )}
            {erro ? <p className="mt-3 text-sm text-red-700">{erro}</p> : null}
          </div>
        )}
      </section>
    </main>
  );
}
