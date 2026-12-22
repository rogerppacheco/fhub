"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { criarComunicado, type EstadoInforma } from "@/lib/acoes-informa";
import { hojeIsoSP } from "@/lib/datas";

const INICIAL: EstadoInforma = {};

export function FormComunicado({ slug }: { slug: string }) {
  const [est, acao, pend] = useActionState(criarComunicado, INICIAL);
  const hoje = hojeIsoSP();
  return (
    <form action={acao} className="grid shrink-0 gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-2">
      <input type="hidden" name="slug" value={slug} />
      <p className="sm:col-span-2 text-sm font-medium">Novo comunicado</p>
      <Input name="titulo" placeholder="Título" required className="sm:col-span-2" />
      <textarea
        name="mensagem"
        required
        rows={3}
        placeholder="Mensagem"
        className="sm:col-span-2 rounded-md border border-input bg-card px-3 py-2 text-sm"
      />
      <Input name="data_programada" type="date" defaultValue={hoje} required />
      <Input name="hora_programada" type="time" defaultValue="10:00" required />
      <Input name="perfil" placeholder="Perfil (opcional)" />
      <Input name="canal" placeholder="Canal (opcional)" />
      <Button type="submit" tamanho="pequeno" disabled={pend} className="sm:col-span-2 sm:w-fit">
        {pend ? "Enviando…" : "Criar comunicado"}
      </Button>
      {est.erro ? <p className="sm:col-span-2 text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="sm:col-span-2 text-sm text-success">{est.detalhe}</p> : null}
    </form>
  );
}
