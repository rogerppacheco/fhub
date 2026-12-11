"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { excluirApoia, toggleApoia, uploadApoia, type EstadoApoia } from "@/lib/acoes-apoia";

const INICIAL: EstadoApoia = {};

export function FormUploadApoia({ slug }: { slug: string }) {
  const [est, acao, pend] = useActionState(uploadApoia, INICIAL);
  return (
    <form action={acao} className="flex shrink-0 flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <input type="hidden" name="slug" value={slug} />
      <p className="text-sm font-medium">Enviar arquivo</p>
      <div className="grid gap-2 sm:grid-cols-3">
        <Input name="titulo" placeholder="Título" />
        <Input name="categoria" placeholder="Categoria" />
        <Input name="arquivo" type="file" required />
      </div>
      <div>
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          {pend ? "Enviando…" : "Upload"}
        </Button>
      </div>
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="text-sm text-emerald-700">{est.detalhe}</p> : null}
    </form>
  );
}

export function AcoesApoia({ slug, id }: { slug: string; id: string }) {
  const [estT, acaoT, pendT] = useActionState(toggleApoia, INICIAL);
  const [estE, acaoE, pendE] = useActionState(excluirApoia, INICIAL);
  const [excluirAberto, setExcluirAberto] = useState(false);
  const formExcluir = `form-apoia-excluir-${id}`;

  return (
    <div className="flex flex-wrap justify-end gap-1">
      <form action={acaoT}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
        <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendT}>
          Ativar/Inativar
        </Button>
      </form>
      <form id={formExcluir} action={acaoE} className="contents">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
      </form>
      <Button
        type="button"
        tamanho="pequeno"
        variante="perigo"
        disabled={pendE}
        onClick={() => setExcluirAberto(true)}
      >
        Excluir
      </Button>
      {estT.erro || estE.erro ? (
        <p className="w-full text-sm text-destructive">{estT.erro || estE.erro}</p>
      ) : null}
      <ModalPadrao
        aberto={excluirAberto}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendE) setExcluirAberto(false);
        }}
        titulo="Excluir arquivo"
        rotuloAcao="Excluir"
        varianteAcao="perigo"
        loading={pendE}
        formId={formExcluir}
      >
        <p className="text-sm leading-6 text-muted-foreground">
          O arquivo sai do repositório Apoia desta empresa.
        </p>
      </ModalPadrao>
    </div>
  );
}
