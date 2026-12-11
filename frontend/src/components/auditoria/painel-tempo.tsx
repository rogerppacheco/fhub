"use client";

import { useActionState } from "react";

import {
  AreaTabela,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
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
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          Métricas de {relatorio.data_ref}
          {relatorio.modulo ? ` · módulo ${relatorio.modulo}` : ""}.
        </p>
        {relatorio.pode_enviar_whatsapp ? (
          <form action={acao} className="flex items-center gap-2">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="data" value={relatorio.data_ref} />
            <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendente}>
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

      <div className="grid shrink-0 gap-2 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-card px-3 py-2.5">
          <p className="text-xs tracking-wide text-muted-foreground uppercase">Sessões</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {total?.qtd ?? modulo?.qtd ?? 0}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card px-3 py-2.5">
          <p className="text-xs tracking-wide text-muted-foreground uppercase">Média</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {formatarSegundosMedios(total?.media ?? modulo?.media)}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card px-3 py-2.5">
          <p className="text-xs tracking-wide text-muted-foreground uppercase">Mediana</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums">
            {formatarSegundosMedios(total?.mediana ?? modulo?.mediana)}
          </p>
        </div>
      </div>

      {linhas.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum tratamento registrado nesta data.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Pessoa</Th>
                <Th>Qtd</Th>
                <Th>Média</Th>
                <Th>Mediana</Th>
                <Th>Outliers</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {linhas.map((linha, indice) => {
                const nome =
                  String(linha.usuario ?? linha.username ?? linha.nome ?? `Linha ${indice + 1}`);
                return (
                  <LinhaTabela key={`${nome}-${indice}`}>
                    <Td className="font-medium">{nome}</Td>
                    <Td className="tabular-nums">{Number(linha.qtd ?? 0)}</Td>
                    <Td className="tabular-nums">
                      {formatarSegundosMedios(
                        typeof linha.media === "number" ? linha.media : Number(linha.media),
                      )}
                    </Td>
                    <Td className="tabular-nums">
                      {formatarSegundosMedios(
                        typeof linha.mediana === "number" ? linha.mediana : Number(linha.mediana),
                      )}
                    </Td>
                    <Td className="tabular-nums">{Number(linha.outliers ?? 0)}</Td>
                  </LinhaTabela>
                );
              })}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}
    </div>
  );
}
