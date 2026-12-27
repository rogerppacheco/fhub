"use client";

import { useEffect, useState } from "react";

import { TelaConfirmacao, type ConfirmacaoPublica } from "@/components/confirmacao/tela-confirmacao";

export function PaginaConfirmarCliente({ token }: { token: string }) {
  const [dados, setDados] = useState<ConfirmacaoPublica | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);

  useEffect(() => {
    let ativo = true;
    void (async () => {
      const resposta = await fetch(`/api/publico/confirmacao/${encodeURIComponent(token)}`, {
        cache: "no-store",
        referrerPolicy: "no-referrer",
      });
      const corpo = (await resposta.json().catch(() => ({}))) as ConfirmacaoPublica & { detail?: string };
      if (!ativo) return;
      if (!resposta.ok) {
        setErro(corpo.detail || "Link não encontrado.");
        setDados(null);
      } else {
        setDados(corpo);
      }
      setCarregando(false);
    })();
    return () => {
      ativo = false;
    };
  }, [token]);

  if (carregando) {
    return (
      <main className="min-h-dvh bg-[#F8FAFC] px-4 py-8 font-[family-name:var(--font-inter)]">
        <p className="text-sm text-slate-600">Carregando confirmação…</p>
      </main>
    );
  }

  return (
    <TelaConfirmacao
      dados={dados}
      erroInicial={erro}
      aoResponder={async (acao, motivo) => {
        const resposta = await fetch(`/api/publico/confirmacao/${encodeURIComponent(token)}/responder`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          cache: "no-store",
          referrerPolicy: "no-referrer",
          body: JSON.stringify({ acao, motivo }),
        });
        const corpo = (await resposta.json().catch(() => ({}))) as { protocolo?: string; detail?: string };
        return { status: resposta.status, protocolo: corpo.protocolo, detail: corpo.detail };
      }}
    />
  );
}
