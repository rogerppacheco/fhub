"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { criarComunicado, type EstadoInforma } from "@/lib/acoes-informa";

const INICIAL: EstadoInforma = {};

export function FormComunicado({ slug }: { slug: string }) {
  const [est, acao, pend] = useActionState(criarComunicado, INICIAL);
  const hoje = new Date().toISOString().slice(0, 10);
  return (
    <form action={acao} className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
      <input type="hidden" name="slug" value={slug} />
      <p className="sm:col-span-2 text-sm font-medium">Novo comunicado</p>
      <Input name="titulo" placeholder="Título" required className="sm:col-span-2" />
      <textarea
        name="mensagem"
        required
        rows={4}
        placeholder="Mensagem"
        className="sm:col-span-2 rounded-lg border border-border bg-background px-3 py-2 text-sm"
      />
      <Input name="data_programada" type="date" defaultValue={hoje} required />
      <Input name="hora_programada" type="time" defaultValue="10:00" required />
      <Input name="perfil" placeholder="Perfil (opcional)" />
      <Input name="canal" placeholder="Canal (opcional)" />
      <Button type="submit" disabled={pend} className="sm:col-span-2">
        {pend ? "Enviando…" : "Criar comunicado"}
      </Button>
      {est.erro ? <p className="sm:col-span-2 text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="sm:col-span-2 text-sm text-emerald-700">{est.detalhe}</p> : null}
    </form>
  );
}
