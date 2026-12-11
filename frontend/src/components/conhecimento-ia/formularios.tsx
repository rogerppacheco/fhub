"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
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
    <form action={acao} className="flex shrink-0 flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <input type="hidden" name="slug" value={slug} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Input name="titulo" placeholder="Título" />
        <Input name="arquivo" type="file" accept=".pdf,.xls,.xlsx,.ppt,.pptx,.doc,.docx" required />
      </div>
      <div>
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          {pend ? "Enviando…" : "Upload documento"}
        </Button>
      </div>
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
    </form>
  );
}

function AcoesIa({
  slug,
  id,
  acaoRemota,
  prefixo,
}: {
  slug: string;
  id: string;
  acaoRemota: typeof acaoDocIa;
  prefixo: string;
}) {
  const [est, acao, pend] = useActionState(acaoRemota, INICIAL);
  const [excluirAberto, setExcluirAberto] = useState(false);
  const formExcluir = `form-${prefixo}-excluir-${id}`;

  return (
    <div className="flex flex-wrap justify-end gap-1">
      {(["toggle", "reprocessar"] as const).map((a) => (
        <form key={a} action={acao}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="acao" value={a} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pend}>
            {a}
          </Button>
        </form>
      ))}
      <form id={formExcluir} action={acao} className="contents">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="acao" value="delete" />
      </form>
      <Button
        type="button"
        tamanho="pequeno"
        variante="perigo"
        disabled={pend}
        onClick={() => setExcluirAberto(true)}
      >
        delete
      </Button>
      {est.erro ? <p className="w-full text-sm text-destructive">{est.erro}</p> : null}
      <ModalPadrao
        aberto={excluirAberto}
        onAbertoChange={(aberto) => {
          if (!aberto && !pend) setExcluirAberto(false);
        }}
        titulo="Excluir item"
        rotuloAcao="Excluir"
        varianteAcao="perigo"
        loading={pend}
        formId={formExcluir}
      >
        <p className="text-sm leading-6 text-muted-foreground">
          O item sai da base de conhecimento da IA.
        </p>
      </ModalPadrao>
    </div>
  );
}

export function AcoesDoc({ slug, id }: { slug: string; id: string }) {
  return <AcoesIa slug={slug} id={id} acaoRemota={acaoDocIa} prefixo="doc-ia" />;
}

export function FormAddUrl({ slug }: { slug: string }) {
  const [est, acao, pend] = useActionState(adicionarUrlIa, INICIAL);
  return (
    <form action={acao} className="flex shrink-0 flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <input type="hidden" name="slug" value={slug} />
      <div className="grid gap-2 sm:grid-cols-2">
        <Input name="titulo" placeholder="Título" />
        <Input name="url" type="url" placeholder="https://" required />
      </div>
      <div>
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          {pend ? "Salvando…" : "Adicionar URL"}
        </Button>
      </div>
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
    </form>
  );
}

export function AcoesUrl({ slug, id }: { slug: string; id: string }) {
  return <AcoesIa slug={slug} id={id} acaoRemota={acaoUrlIa} prefixo="url-ia" />;
}
