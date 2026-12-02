"use client";

import { useActionState, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { iniciarLigacaoComOpcoes } from "@/lib/acoes-auditoria";
import { ACAO_INICIAL } from "@/lib/auditoria-modelos";

type Opcoes = {
  voice_provider?: string;
  sonax_ramais?: Array<number | string>;
  zenvia_source_numbers?: string[];
};

type Props = {
  slug: string;
  vendaId: number;
  telefone1?: string | null;
  telefone2?: string | null;
  aberto: boolean;
  onFechar: () => void;
};

export function ModalLigar({
  slug,
  vendaId,
  telefone1,
  telefone2,
  aberto,
  onFechar,
}: Props) {
  const [estado, acao, pendente] = useActionState(iniciarLigacaoComOpcoes, ACAO_INICIAL);
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null);
  const [destino, setDestino] = useState(telefone1 || "");

  useEffect(() => {
    if (!aberto) return;
    fetch(`/t/${slug}/auditoria/opcoes-ligacao`)
      .then((r) => r.json())
      .then((dados: Opcoes) => setOpcoes(dados))
      .catch(() => setOpcoes({}));
  }, [aberto, slug]);

  if (!aberto) return null;

  const provider = (opcoes?.voice_provider || "sonax").toLowerCase();
  const ramais = opcoes?.sonax_ramais || [];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-ligar"
        className="w-full max-w-md rounded-2xl border border-border bg-card p-5 shadow-lg"
      >
        <h2 id="titulo-ligar" className="text-base font-semibold">
          Ligar e gravar
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Provedor: {provider.toUpperCase()}
        </p>

        <form action={acao} className="mt-4 flex flex-col gap-3">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="venda_id" value={vendaId} />

          <div className="flex flex-wrap gap-2">
            {telefone1 ? (
              <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setDestino(telefone1)}>
                Tel 1: {telefone1}
              </Button>
            ) : null}
            {telefone2 ? (
              <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => setDestino(telefone2)}>
                Tel 2: {telefone2}
              </Button>
            ) : null}
          </div>

          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Destino</span>
            <Input
              name="destino"
              value={destino}
              onChange={(e) => setDestino(e.target.value)}
              required
            />
          </label>

          {provider === "sonax" && ramais.length > 0 ? (
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Ramal Sonax</span>
              <select name="ramal" className="h-10 rounded-lg border border-border bg-background px-3" required>
                {ramais.map((r) => (
                  <option key={String(r)} value={String(r)}>
                    {String(r)}
                  </option>
                ))}
              </select>
            </label>
          ) : null}

          {provider === "zenvia" ? (
            <label className="flex flex-col gap-1 text-sm">
              <span className="text-muted-foreground">Número origem (Zenvia)</span>
              <Input name="numero_origem" placeholder="Opcional" />
            </label>
          ) : null}

          {estado.erro ? (
            <p role="alert" className="text-sm text-destructive">
              {estado.erro}
            </p>
          ) : null}
          {estado.ok ? (
            <p role="status" className="text-sm text-muted-foreground">
              {estado.detalhe}
            </p>
          ) : null}

          <div className="flex justify-end gap-2">
            <Button type="button" variante="contorno" onClick={onFechar}>
              Fechar
            </Button>
            <Button type="submit" disabled={pendente}>
              {pendente ? "Iniciando…" : "Iniciar ligação"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
