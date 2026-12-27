"use client";

import { useCallback, useEffect, useState } from "react";

import { usePollingPausado } from "@/hooks/use-polling-pausado";
import { compartilharOuCopiar, copiarLink } from "@/lib/compartilhar-link";
import { qrSvgLocal } from "@/lib/qr-local";

type ItemLink = {
  id: number;
  protocolo: string;
  status: string;
  expira_em: string;
  resumo_exibicao: { plano?: string; valor?: string; endereco_parcial?: string };
};

type Props = {
  slug: string;
};

export function LinksConfirmacao({ slug }: Props) {
  const [aberto, setAberto] = useState(false);
  const [itens, setItens] = useState<ItemLink[]>([]);
  const [plano, setPlano] = useState("Fibra 500 Mega");
  const [valor, setValor] = useState("R$ 99,90");
  const [endereco, setEndereco] = useState("Rua das Flores, Centro");
  const [urlPublica, setUrlPublica] = useState("");
  const [qr, setQr] = useState("");
  const [aviso, setAviso] = useState("");
  const pausado = usePollingPausado();

  const carregar = useCallback(async () => {
    const resposta = await fetch(`/api/assistente/confirmacoes?slug=${encodeURIComponent(slug)}`, {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!resposta.ok) return;
    const dados = (await resposta.json()) as { itens?: ItemLink[] };
    setItens(dados.itens || []);
  }, [slug]);

  useEffect(() => {
    if (!aberto || pausado) return;
    const pendente = itens.some((item) => item.status === "PENDENTE");
    if (!pendente) return;
    const timer = window.setInterval(() => {
      void carregar();
    }, 8000);
    return () => window.clearInterval(timer);
  }, [aberto, pausado, itens, carregar]);

  const emitir = async () => {
    setAviso("");
    setUrlPublica("");
    setQr("");
    const resposta = await fetch(`/api/assistente/confirmacoes?slug=${encodeURIComponent(slug)}`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        resumo_exibicao: { plano, valor, endereco_parcial: endereco },
      }),
    });
    const dados = (await resposta.json().catch(() => ({}))) as { url_publica?: string; detail?: string };
    if (!resposta.ok || !dados.url_publica) {
      setAviso(dados.detail || "Não foi possível criar o link.");
      return;
    }
    const absoluta = new URL(dados.url_publica, window.location.origin).toString();
    setUrlPublica(absoluta);
    setQr(await qrSvgLocal(absoluta));
    await carregar();
  };

  return (
    <div>
      <button
        type="button"
        onClick={() => {
          setAberto(true);
          void carregar();
        }}
        className="inline-flex h-10 items-center rounded-md border border-slate-200 bg-white px-3 text-sm"
      >
        Links de confirmação
      </button>
      {aberto ? (
        <div className="fixed inset-0 z-30 flex justify-end bg-slate-900/30">
          <aside className="flex h-full w-full max-w-md flex-col overflow-y-auto bg-white p-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold">Links de confirmação</h2>
              <button type="button" onClick={() => setAberto(false)} className="text-sm text-slate-600">
                Fechar
              </button>
            </div>
            <div className="mt-3 space-y-2">
              <input value={plano} onChange={(evento) => setPlano(evento.target.value)} className="h-10 w-full rounded-md border border-slate-300 px-2 text-sm" aria-label="Plano" />
              <input value={valor} onChange={(evento) => setValor(evento.target.value)} className="h-10 w-full rounded-md border border-slate-300 px-2 text-sm" aria-label="Valor" />
              <input value={endereco} onChange={(evento) => setEndereco(evento.target.value)} className="h-10 w-full rounded-md border border-slate-300 px-2 text-sm" aria-label="Endereço parcial" />
              <button type="button" onClick={() => void emitir()} className="h-10 w-full rounded-md bg-slate-900 text-sm text-white">
                Emitir link de teste
              </button>
            </div>
            {urlPublica ? (
              <div className="mt-4 rounded-lg border border-slate-200 p-3">
                <p className="break-all text-xs text-slate-700">{urlPublica}</p>
                {qr ? <div className="mt-2" dangerouslySetInnerHTML={{ __html: qr }} /> : null}
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className="rounded-md border border-slate-200 px-3 py-2 text-xs"
                    onClick={() => void copiarLink(urlPublica).then(() => setAviso("Link copiado."))}
                  >
                    Copiar link
                  </button>
                  <button
                    type="button"
                    className="rounded-md border border-slate-200 px-3 py-2 text-xs"
                    onClick={() => void compartilharOuCopiar(urlPublica).then((modo) => setAviso(modo === "copiado" ? "Link copiado." : "Link compartilhado."))}
                  >
                    Compartilhar
                  </button>
                </div>
              </div>
            ) : null}
            {aviso ? <p className="mt-2 text-xs text-slate-600">{aviso}</p> : null}
            <ul className="mt-4 space-y-2">
              {itens.map((item) => (
                <li key={item.id} className="rounded-lg border border-slate-100 p-2 text-xs text-slate-700">
                  <span className="font-medium">{item.protocolo}</span>
                  <span className="ml-2">{item.status}</span>
                  <p className="mt-1">{item.resumo_exibicao.plano}</p>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
