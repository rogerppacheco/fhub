"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  cancelarLogOsab,
  enviarImportacao,
  reverterLogOsab,
  type EstadoImportacao,
} from "@/lib/acoes-importacoes";

const INICIAL: EstadoImportacao = {};

export function FormUploadImportacao({
  slug,
  tipo,
  rotulo,
}: {
  slug: string;
  tipo: string;
  rotulo: string;
}) {
  const [est, acao, pend] = useActionState(enviarImportacao, INICIAL);
  return (
    <form action={acao} className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="tipo" value={tipo} />
      <p className="text-sm font-medium">Enviar arquivo — {rotulo}</p>
      <Input name="arquivo" type="file" required />
      {tipo === "osab" ? (
        <label className="flex items-center gap-2 text-sm text-muted-foreground">
          <input type="checkbox" name="enviar_whatsapp" value="1" defaultChecked />
          Enviar WhatsApp ao concluir
        </label>
      ) : null}
      <Button type="submit" disabled={pend}>
        {pend ? "Enviando…" : "Importar"}
      </Button>
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="text-sm text-emerald-700">{est.detalhe ?? "OK"}</p> : null}
    </form>
  );
}

export function AcoesLogOsab({ slug, id }: { slug: string; id: string }) {
  const [estC, acaoC, pendC] = useActionState(cancelarLogOsab, INICIAL);
  const [estR, acaoR, pendR] = useActionState(reverterLogOsab, INICIAL);
  return (
    <div className="flex flex-wrap gap-2">
      <form action={acaoC}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
        <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendC}>
          Cancelar
        </Button>
      </form>
      <form action={acaoR}>
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
        <Button type="submit" tamanho="pequeno" variante="perigo" disabled={pendR}>
          Reverter
        </Button>
      </form>
      {estC.erro || estR.erro ? (
        <p className="w-full text-sm text-destructive">{estC.erro || estR.erro}</p>
      ) : null}
    </div>
  );
}
