"use client";

import Link from "next/link";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { registrarRespostaGc, type EstadoAntecipar } from "@/lib/acoes-antecipar";

const INICIAL: EstadoAntecipar = {};

const OPCOES_RESPOSTA = [
  { valor: "solicitado", rotulo: "Solicitado" },
  { valor: "antecipada", rotulo: "Antecipada" },
  { valor: "nao_antecipada", rotulo: "Não antecipada" },
];

type Props = {
  slug: string;
  itens: Array<Record<string, unknown>>;
};

export function PainelHistoricoAntecipar({ slug, itens }: Props) {
  const [est, acao, pend] = useActionState(registrarRespostaGc, INICIAL);

  return (
    <div className="flex flex-col gap-3">
      <Link
        href={`/t/${slug}/antecipar-instalacao/exportar`}
        className="self-start text-sm underline-offset-4 hover:underline"
      >
        Exportar histórico
      </Link>
      {est.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {est.erro}
        </p>
      ) : null}
      {est.ok ? (
        <p role="status" className="text-sm text-muted-foreground">
          {est.detalhe}
        </p>
      ) : null}
      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhum histórico de antecipação.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {itens.slice(0, 100).map((item, i) => {
            const id = Number(item.id);
            const temResposta = Boolean(item.resposta_gc);
            const podeRegistrar = Boolean(item.pode_registrar_resposta_gc) && !temResposta && id > 0;
            return (
              <li key={String(item.id ?? i)} className="flex flex-col gap-2 px-4 py-3 text-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-medium">
                      {String(item.cliente_nome || item.os || item.ordem_servico || item.venda_id || `#${item.id ?? i + 1}`)}
                    </p>
                    <p className="text-muted-foreground">
                      {[item.tipo_solicitacao || item.tipo, item.status, item.criado_em]
                        .filter(Boolean)
                        .map(String)
                        .join(" · ")}
                    </p>
                  </div>
                  <span className="text-muted-foreground">
                    {String(item.resposta_gc_label || item.resposta_gc || "Sem resposta GC")}
                  </span>
                </div>
                {podeRegistrar ? (
                  <form action={acao} className="flex flex-wrap items-end gap-2 border-t border-border/60 pt-2">
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="id" value={String(id)} />
                    <label className="flex flex-col gap-1 text-xs">
                      <span className="text-muted-foreground">Resposta GC</span>
                      <select
                        name="resposta_gc"
                        required
                        defaultValue=""
                        className="h-9 rounded-lg border border-border bg-background px-2 text-sm"
                      >
                        <option value="" disabled>
                          Selecione
                        </option>
                        {OPCOES_RESPOSTA.map((o) => (
                          <option key={o.valor} value={o.valor}>
                            {o.rotulo}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex min-w-[12rem] flex-1 flex-col gap-1 text-xs">
                      <span className="text-muted-foreground">Complemento ao vendedor</span>
                      <Input name="complemento_mensagem_vendedor" placeholder="Opcional" />
                    </label>
                    <Button type="submit" tamanho="pequeno" disabled={pend}>
                      {pend ? "Enviando…" : "Registrar"}
                    </Button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
