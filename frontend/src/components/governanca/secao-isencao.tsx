"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { salvarIsencaoBoleto, type EstadoGovernanca } from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};
const CLASSE_SELECT = "h-control-form rounded-md border border-input bg-card px-3 text-sm";

type Props = { slug: string; config: Record<string, unknown> | null };

export function SecaoIsencao({ slug, config }: Props) {
  const [est, acao, pend] = useActionState(salvarIsencaoBoleto, INICIAL);
  if (!config) {
    return <p className="text-sm text-muted-foreground">Configuração de isenção indisponível.</p>;
  }
  const bloqueado = config.pode_editar === false;
  return (
    <form action={acao} className="rounded-lg border border-border bg-card p-3">
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold">Isenção de boleto por volume</h2>
          <p className="text-xs text-muted-foreground">
            Vendedor com instaladas do mês a partir do limiar fica sem o desconto de boleto no
            líquido da folha. O indicador individual Desconta Boleto PAP continua valendo abaixo
            do limiar.
          </p>
        </div>
        {bloqueado ? null : (
          <Button type="submit" tamanho="pequeno" disabled={pend}>
            {pend ? "Salvando…" : "Salvar"}
          </Button>
        )}
      </div>
      <input type="hidden" name="slug" value={slug} />
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Isentar boleto por volume?</span>
          <select
            name="ativo"
            className={CLASSE_SELECT}
            defaultValue={config.ativo ? "1" : "0"}
            disabled={bloqueado}
          >
            <option value="1">SIM</option>
            <option value="0">NÃO</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">A partir de quantas vendas</span>
          <Input
            name="min_vendas_instaladas"
            type="number"
            min={1}
            defaultValue={String(config.min_vendas_instaladas ?? 30)}
            disabled={bloqueado}
            className="w-36"
          />
        </label>
        <p className="pb-2 text-xs text-muted-foreground">Padrão: a partir de 30 vendas instaladas no mês.</p>
      </div>
      {bloqueado ? (
        <p className="mt-2 text-sm text-muted-foreground">Somente Diretoria e Admin editam esta regra.</p>
      ) : null}
      {est.erro ? <p className="mt-2 text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="mt-2 text-sm text-muted-foreground">{est.detalhe}</p> : null}
    </form>
  );
}
