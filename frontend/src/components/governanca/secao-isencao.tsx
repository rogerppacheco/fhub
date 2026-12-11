"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { salvarIsencaoBoleto, type EstadoGovernanca } from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};

type Props = { slug: string; config: Record<string, unknown> | null };

export function SecaoIsencao({ slug, config }: Props) {
  const [est, acao, pend] = useActionState(salvarIsencaoBoleto, INICIAL);
  if (!config) {
    return <p className="text-sm text-muted-foreground">Configuração de isenção indisponível.</p>;
  }
  return (
    <form action={acao} className="flex max-w-md flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <h2 className="text-sm font-semibold">Isenção boleto por volume</h2>
      <input type="hidden" name="slug" value={slug} />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          name="ativo"
          value="1"
          defaultChecked={Boolean(config.ativo)}
          disabled={config.pode_editar === false}
        />
        Ativa
      </label>
      <label className="flex flex-col gap-1 text-sm">
        <span className="text-muted-foreground">Mín. vendas instaladas</span>
        <Input
          name="min_vendas_instaladas"
          type="number"
          min={1}
          defaultValue={String(config.min_vendas_instaladas ?? 30)}
          disabled={config.pode_editar === false}
        />
      </label>
      {config.pode_editar === false ? (
        <p className="text-sm text-muted-foreground">Somente Diretoria/Admin editam.</p>
      ) : (
        <Button type="submit" tamanho="pequeno" disabled={pend} className="w-fit">
          {pend ? "Salvando…" : "Salvar"}
        </Button>
      )}
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="text-sm text-muted-foreground">{est.detalhe}</p> : null}
    </form>
  );
}
