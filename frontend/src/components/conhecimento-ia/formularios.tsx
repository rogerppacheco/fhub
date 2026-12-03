"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  acaoDocIa,
  acaoUrlIa,
  adicionarUrlIa,
  uploadDocIa,
  type EstadoConhecimento,
} from "@/lib/acoes-conhecimento-ia";

const INICIAL: EstadoConhecimento = {};

export function FormUploadDoc({ slug }: { slug: string }) {
  const [est, acao, pend] = useActionState(uploadDocIa, INICIAL);
  return (
    <form action={acao} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
      <input type="hidden" name="slug" value={slug} />
      <Input name="titulo" placeholder="Título" />
      <Input name="arquivo" type="file" accept=".pdf,.xls,.xlsx,.ppt,.pptx,.doc,.docx" required />
      <Button type="submit" disabled={pend}>
        {pend ? "Enviando…" : "Upload documento"}
      </Button>
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
    </form>
  );
}

export function AcoesDoc({ slug, id }: { slug: string; id: string }) {
  const [est, acao, pend] = useActionState(acaoDocIa, INICIAL);
  return (
    <div className="flex flex-wrap gap-2">
      {(["toggle", "reprocessar", "delete"] as const).map((a) => (
        <form key={a} action={acao}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="acao" value={a} />
          <Button
            type="submit"
            tamanho="pequeno"
            variante={a === "delete" ? "perigo" : "contorno"}
            disabled={pend}
          >
            {a}
          </Button>
        </form>
      ))}
      {est.erro ? <p className="w-full text-sm text-destructive">{est.erro}</p> : null}
    </div>
  );
}

export function FormAddUrl({ slug }: { slug: string }) {
  const [est, acao, pend] = useActionState(adicionarUrlIa, INICIAL);
  return (
    <form action={acao} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
      <input type="hidden" name="slug" value={slug} />
      <Input name="titulo" placeholder="Título" />
      <Input name="url" type="url" placeholder="https://" required />
      <Button type="submit" disabled={pend}>
        {pend ? "Salvando…" : "Adicionar URL"}
      </Button>
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
    </form>
  );
}

export function AcoesUrl({ slug, id }: { slug: string; id: string }) {
  const [est, acao, pend] = useActionState(acaoUrlIa, INICIAL);
  return (
    <div className="flex flex-wrap gap-2">
      {(["toggle", "reprocessar", "delete"] as const).map((a) => (
        <form key={a} action={acao}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="acao" value={a} />
          <Button
            type="submit"
            tamanho="pequeno"
            variante={a === "delete" ? "perigo" : "contorno"}
            disabled={pend}
          >
            {a}
          </Button>
        </form>
      ))}
      {est.erro ? <p className="w-full text-sm text-destructive">{est.erro}</p> : null}
    </div>
  );
}
