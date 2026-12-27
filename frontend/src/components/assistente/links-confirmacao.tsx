"use client";

import { Link2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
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
      <Button
        type="button"
        variante="contorno"
        onClick={() => {
          setAberto(true);
          void carregar();
        }}
      >
        <Link2 aria-hidden="true" />
        Links de confirmação
      </Button>
      {aberto ? (
        <div className="fixed inset-0 z-30 flex justify-end bg-black/45 dark:bg-black/65">
          <aside className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-border bg-card p-4 text-foreground shadow-flutuante">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold tracking-tight">Links de confirmação</h2>
              <Button type="button" variante="discreto" tamanho="pequeno" onClick={() => setAberto(false)}>
                Fechar
              </Button>
            </div>
            <div className="mt-3 space-y-2">
              <input value={plano} onChange={(evento) => setPlano(evento.target.value)} className="h-control-form w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="Plano" />
              <input value={valor} onChange={(evento) => setValor(evento.target.value)} className="h-control-form w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="Valor" />
              <input value={endereco} onChange={(evento) => setEndereco(evento.target.value)} className="h-control-form w-full rounded-md border border-input bg-card px-3 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25" aria-label="Endereço parcial" />
              <Button type="button" className="w-full" onClick={() => void emitir()}>
                Emitir link de teste
              </Button>
            </div>
            {urlPublica ? (
              <div className="mt-4 rounded-lg border border-border bg-background p-3">
                <p className="break-all text-xs text-foreground">{urlPublica}</p>
                {qr ? <div className="mt-2" dangerouslySetInnerHTML={{ __html: qr }} /> : null}
                <div className="mt-2 flex gap-2">
                  <Button
                    type="button"
                    variante="contorno"
                    tamanho="pequeno"
                    onClick={() => void copiarLink(urlPublica).then(() => setAviso("Link copiado."))}
                  >
                    Copiar link
                  </Button>
                  <Button
                    type="button"
                    variante="contorno"
                    tamanho="pequeno"
                    onClick={() => void compartilharOuCopiar(urlPublica).then((modo) => setAviso(modo === "copiado" ? "Link copiado." : "Link compartilhado."))}
                  >
                    Compartilhar
                  </Button>
                </div>
              </div>
            ) : null}
            {aviso ? <p className="mt-2 text-xs text-muted-foreground">{aviso}</p> : null}
            <ul className="mt-4 space-y-2">
              {itens.map((item) => (
                <li key={item.id} className="rounded-lg border border-border bg-background p-2 text-xs text-foreground">
                  <span className="font-medium">{item.protocolo}</span>
                  <span className="ml-2 text-muted-foreground">{item.status}</span>
                  <p className="mt-1 text-muted-foreground">{item.resumo_exibicao.plano}</p>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      ) : null}
    </div>
  );
}
