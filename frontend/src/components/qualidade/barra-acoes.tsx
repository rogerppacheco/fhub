"use client";

import { useActionState } from "react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  enviarAtrasadosCobranca,
  salvarFocoTratamento,
  sincronizarFaltantes,
  type EstadoAcaoQualidade,
} from "@/lib/acoes-qualidade";

const INICIAL: EstadoAcaoQualidade = {};

type Props = {
  slug: string;
  mes: string;
  aba: string;
  indicador?: string;
  segmento?: string;
  filas?: Record<string, number>;
};

export function BarraAcoesQualidade({
  slug,
  mes,
  aba,
  indicador = "FPD",
  segmento = "",
  filas = {},
}: Props) {
  const [estFoco, acaoFoco, pendFoco] = useActionState(salvarFocoTratamento, INICIAL);
  const [estSync, acaoSync, pendSync] = useActionState(sincronizarFaltantes, INICIAL);
  const [estMass, acaoMass, pendMass] = useActionState(enviarAtrasadosCobranca, INICIAL);

  const chips = Object.entries(filas).filter(([, n]) => typeof n === "number");

  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-3 sm:p-4">
      <div className="flex flex-wrap items-end gap-3">
        <form action={acaoFoco} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="slug" value={slug} />
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Indicador (foco)</span>
            <select
              name="indicador"
              defaultValue={indicador}
              className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm"
            >
              <option value="FPD">FPD</option>
              <option value="SPD">SPD</option>
              <option value="TPD">TPD</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Segmento</span>
            <select
              name="segmento"
              defaultValue={segmento}
              className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm"
            >
              <option value="">Todos</option>
              <option value="Varejo">Varejo</option>
              <option value="Empresarial">Empresarial</option>
            </select>
          </label>
          <Button type="submit" tamanho="pequeno" disabled={pendFoco}>
            {pendFoco ? "Salvando…" : "Salvar foco"}
          </Button>
        </form>

        <form action={acaoSync} className="flex items-end gap-2">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="mes" value={mes} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendSync}>
            {pendSync ? "Sincronizando…" : "Sync faltantes"}
          </Button>
        </form>

        {aba === "envios" || aba === "tratamento" ? (
          <form
            action={acaoMass}
            className="flex items-end gap-2"
            onSubmit={(e) => {
              if (!window.confirm("Enviar cobrança dos atrasados desta fila/mês?")) {
                e.preventDefault();
              }
            }}
          >
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="mes" value={mes} />
            <input type="hidden" name="fila" value="tratamento" />
            <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendMass}>
              {pendMass ? "Enviando…" : "Enviar atrasados"}
            </Button>
          </form>
        ) : null}

        <Link
          href={`/t/${slug}/qualidade/exportar?mes=${encodeURIComponent(mes)}`}
          className="rounded-lg border border-border px-3 py-1.5 text-sm hover:bg-muted"
        >
          Excel
        </Link>
      </div>

      {chips.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 text-xs">
          {chips.map(([chave, n]) => (
            <span key={chave} className="rounded-md bg-muted px-2 py-0.5 text-muted-foreground">
              {chave.replaceAll("_", " ")}: <strong className="text-foreground">{n}</strong>
            </span>
          ))}
        </div>
      ) : null}

      {[estFoco, estSync, estMass].map((est, i) =>
        est.erro ? (
          <p key={`e-${i}`} role="alert" className="text-sm text-destructive">
            {est.erro}
          </p>
        ) : est.ok ? (
          <p key={`o-${i}`} role="status" className="text-sm text-muted-foreground">
            {est.detalhe}
          </p>
        ) : null,
      )}
    </div>
  );
}
