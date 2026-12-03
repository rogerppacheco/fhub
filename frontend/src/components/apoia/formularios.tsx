"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { excluirApoia, toggleApoia, uploadApoia, type EstadoApoia } from "@/lib/acoes-apoia";

const INICIAL: EstadoApoia = {};

export function FormUploadApoia({ slug }: { slug: string }) {
  const [est, acao, pend] = useActionState(uploadApoia, INICIAL);
  return (
    <form action={acao} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
      <input type="hidden" name="slug" value={slug} />
      <p className="text-sm font-medium">Enviar arquivo</p>
      <Input name="titulo" placeholder="Título" />
      <Input name="categoria" placeholder="Categoria" />
      <Input name="arquivo" type="file" required />
      <Button type="submit" disabled={pend}>
        {pend ? "Enviando…" : "Upload"}
      </Button>
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="text-sm text-emerald-700">{est.detalhe}</p> : null}
    </form>
  );
}

export function AcoesApoia({ slug, id }: { slug: string; id: string }) {
  const [estT, acaoT, pendT] = useActionState(toggleApoia, INICIAL);
  const [estE, acaoE, pendE] = useActionState(excluirApoia, INICIAL);
  return (
    <div className="flex flex-wrap gap-2">
      <form action={acaoT}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
        <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendT}>
          Ativar/Inativar
        </Button>
      </form>
      <form action={acaoE}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
        <Button type="submit" tamanho="pequeno" variante="perigo" disabled={pendE}>
          Excluir
        </Button>
      </form>
      {estT.erro || estE.erro ? (
        <p className="w-full text-sm text-destructive">{estT.erro || estE.erro}</p>
      ) : null}
    </div>
  );
}
