"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { enviarRelatorioTempo } from "@/lib/acoes-auditoria";
import {
  ACAO_INICIAL,
  formatarSegundosMedios,
  type RelatorioTempo,
} from "@/lib/auditoria-modelos";

type Props = { slug: string; relatorio: RelatorioTempo };

export function PainelTempo({ slug, relatorio }: Props) {
  const [estado, acao, pendente] = useActionState(enviarRelatorioTempo, ACAO_INICIAL);
  const modulo =
    relatorio.metricas.modulos?.AUDITORIA ??
    Object.values(relatorio.metricas.modulos ?? {})[0];
  const total = relatorio.metricas.total_geral;
  const linhas = modulo?.linhas ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            Métricas de {relatorio.data_ref}
            {relatorio.modulo ? ` · módulo ${relatorio.modulo}` : ""}.
          </p>
        </div>
        {relatorio.pode_enviar_whatsapp ? (
          <form action={acao} className="flex items-center gap-3">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="data" value={relatorio.data_ref} />
            <Button type="submit" variante="contorno" disabled={pendente}>
              {pendente ? "Enviando…" : "Enviar relatório WhatsApp"}
            </Button>
          </form>
        ) : null}
      </div>

      {estado.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {estado.erro}
        </p>
      ) : null}
      {estado.ok ? (
        <p role="status" className="text-sm text-success">
          Relatório enviado.
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card px-5 py-4 shadow-xs">
          <p className="text-xs tracking-wide text-muted-foreground uppercase">Sessões</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">
            {total?.qtd ?? modulo?.qtd ?? 0}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card px-5 py-4 shadow-xs">
          <p className="text-xs tracking-wide text-muted-foreground uppercase">Média</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">
            {formatarSegundosMedios(total?.media ?? modulo?.media)}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card px-5 py-4 shadow-xs">
          <p className="text-xs tracking-wide text-muted-foreground uppercase">Mediana</p>
          <p className="mt-2 text-3xl font-semibold tabular-nums">
            {formatarSegundosMedios(total?.mediana ?? modulo?.mediana)}
          </p>
        </div>
      </div>

      {linhas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          Nenhum tratamento registrado nesta data.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Pessoa
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Qtd
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Média
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Mediana
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Outliers
                  </th>
                </tr>
              </thead>
              <tbody>
                {linhas.map((linha, indice) => {
                  const nome =
                    String(linha.usuario ?? linha.username ?? linha.nome ?? `Linha ${indice + 1}`);
                  return (
                    <tr key={`${nome}-${indice}`} className="border-b border-border last:border-0">
                      <td className="px-5 py-3.5 font-medium">{nome}</td>
                      <td className="px-5 py-3.5 tabular-nums">{Number(linha.qtd ?? 0)}</td>
                      <td className="px-5 py-3.5 tabular-nums">
                        {formatarSegundosMedios(
                          typeof linha.media === "number" ? linha.media : Number(linha.media),
                        )}
                      </td>
                      <td className="px-5 py-3.5 tabular-nums">
                        {formatarSegundosMedios(
                          typeof linha.mediana === "number" ? linha.mediana : Number(linha.mediana),
                        )}
                      </td>
                      <td className="px-5 py-3.5 tabular-nums">{Number(linha.outliers ?? 0)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
