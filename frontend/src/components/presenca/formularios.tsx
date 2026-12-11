"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  confirmarDiaPresenca,
  salvarRegistroPresenca,
  type EstadoPresenca,
} from "@/lib/acoes-presenca";

const INICIAL: EstadoPresenca = {};
const CLASSE_SELECT =
  "h-control-form w-full rounded-md border border-input bg-card px-3 text-sm";

export function FormMarcarPresenca({
  slug,
  colaboradorId,
  motivos,
}: {
  slug: string;
  colaboradorId: string;
  motivos: Array<Record<string, unknown>>;
}) {
  const [est, acao, pend] = useActionState(salvarRegistroPresenca, INICIAL);
  const hoje = new Date().toISOString().slice(0, 10);
  return (
    <form action={acao} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="colaborador" value={colaboradorId} />
      <p className="text-sm font-medium">Marcar presença</p>
      <div className="grid gap-2 sm:grid-cols-2">
        <Input name="data" type="date" defaultValue={hoje} required />
        <select name="status" className={CLASSE_SELECT} defaultValue="1">
          <option value="1">Presente</option>
          <option value="0">Ausente</option>
        </select>
        <select name="motivo" className={CLASSE_SELECT} defaultValue="">
          <option value="">Motivo (opcional)</option>
          {motivos.map((m) => (
            <option key={String(m.id)} value={String(m.id)}>
              {String(m.motivo ?? m.nome ?? m.id)}
            </option>
          ))}
        </select>
        <Input name="observacao" placeholder="Observação" />
      </div>
      <div>
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          {pend ? "Salvando…" : "Salvar"}
        </Button>
      </div>
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="text-sm text-emerald-700">Salvo.</p> : null}
    </form>
  );
}

export function FormConfirmacaoDia({ slug }: { slug: string }) {
  const [est, acao, pend] = useActionState(confirmarDiaPresenca, INICIAL);
  const hoje = new Date().toISOString().slice(0, 10);
  return (
    <form action={acao} className="flex flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <input type="hidden" name="slug" value={slug} />
      <p className="text-sm font-medium">Confirmação do dia (selfie)</p>
      <Input name="data" type="date" defaultValue={hoje} required />
      <input
        name="foto"
        type="file"
        accept="image/*"
        capture="user"
        className="block h-control-form w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-1.5"
      />
      <div className="grid gap-2 sm:grid-cols-2">
        <Input name="latitude" placeholder="Latitude (opcional)" />
        <Input name="longitude" placeholder="Longitude (opcional)" />
      </div>
      <Input name="observacao" placeholder="Observação" />
      <div>
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          {pend ? "Enviando…" : "Confirmar dia"}
        </Button>
      </div>
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="text-sm text-emerald-700">{est.detalhe ?? "OK"}</p> : null}
    </form>
  );
}
