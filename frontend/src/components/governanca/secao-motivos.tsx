"use client";

import { useActionState } from "react";

import { MensagemEstado } from "@/components/governanca/mensagem-estado";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  excluirMotivoAusencia,
  salvarMotivoAusencia,
  type EstadoGovernanca,
} from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};

type Props = { slug: string; itens: Array<Record<string, unknown>> };

export function SecaoMotivos({ slug, itens }: Props) {
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(salvarMotivoAusencia, INICIAL);
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirMotivoAusencia, INICIAL);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Motivos de Ausência</h2>
      <MensagemEstado
        erro={estSalvar.erro || estExcluir.erro}
        ok={estSalvar.ok || estExcluir.ok}
        detalhe={estSalvar.detalhe || estExcluir.detalhe}
      />
      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {itens.map((m) => (
          <li key={String(m.id)} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
            <span>
              {String(m.motivo)}
              {m.gera_desconto ? " · gera desconto" : ""}
            </span>
            <form action={acaoExcluir}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="id" value={String(m.id)} />
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendExcluir}>
                Excluir
              </Button>
            </form>
          </li>
        ))}
      </ul>
      <form action={acaoSalvar} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="slug" value={slug} />
        <Input name="motivo" placeholder="Novo motivo" required className="max-w-sm" />
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="gera_desconto" value="1" />
          Gera desconto
        </label>
        <Button type="submit" tamanho="pequeno" disabled={pendSalvar}>
          Adicionar
        </Button>
      </form>
    </div>
  );
}
