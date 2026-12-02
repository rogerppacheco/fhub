"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  sincronizarLigacoesLote,
  sincronizarVendasPap,
} from "@/lib/acoes-auditoria";
import { ACAO_INICIAL } from "@/lib/auditoria-modelos";

type Props = { slug: string; aba: string };

export function BarraAcoesAuditoria({ slug, aba }: Props) {
  const router = useRouter();
  const [estLote, acaoLote, pendLote] = useActionState(sincronizarLigacoesLote, ACAO_INICIAL);
  const [estPap, acaoPap, pendPap] = useActionState(sincronizarVendasPap, ACAO_INICIAL);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <form action={acaoPap}>
          <input type="hidden" name="slug" value={slug} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendPap}>
            {pendPap ? "Sincronizando…" : "Sync vendas PAP"}
          </Button>
        </form>
        <form action={acaoLote}>
          <input type="hidden" name="slug" value={slug} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendLote}>
            {pendLote ? "Sincronizando…" : "Sync ligações (lote)"}
          </Button>
        </form>
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          onClick={() => router.refresh()}
        >
          Atualizar
        </Button>
        <span className="self-center text-xs text-muted-foreground">Aba: {aba}</span>
      </div>
      {estPap.erro || estLote.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {estPap.erro || estLote.erro}
        </p>
      ) : null}
      {estPap.ok || estLote.ok ? (
        <p role="status" className="text-sm text-muted-foreground">
          {estPap.detalhe || estLote.detalhe || "Sincronização solicitada."}
        </p>
      ) : null}
    </div>
  );
}
