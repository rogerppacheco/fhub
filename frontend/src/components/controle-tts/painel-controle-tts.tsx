"use client";

import { useRouter } from "next/navigation";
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
import { alternarTratadoTts, type EstadoControleTts } from "@/lib/acoes-controle-tts";
import { cn } from "@/lib/utils";

const INICIAL: EstadoControleTts = {};

type Item = {
  matricula_vendedor: string;
  ultima_venda?: string | null;
  dias_sem_vender?: number | null;
};

type Marcacao = {
  matricula_vendedor: string;
  data: string;
  tipo: string;
};

type Props = {
  slug: string;
  aba: "controle" | "mes";
  dataReferencia: string;
  itens: Item[];
  marcacoes: Marcacao[];
  proximo: Item | null;
  hojeIso: string;
  mesIso: string;
  diasNoMes: number;
};

function classeDias(dias: number | null | undefined) {
  if (dias === null || dias === undefined) return "bg-destructive/15 text-destructive";
  if (dias === 0) return "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  if (dias >= 1 && dias <= 7) return "bg-amber-500/20 text-amber-800 dark:text-amber-200";
  return "bg-destructive/15 text-destructive";
}

function mapaMarcacoes(marcacoes: Marcacao[]) {
  const m = new Map<string, string>();
  for (const x of marcacoes) {
    m.set(`${x.matricula_vendedor}|${x.data}`, x.tipo || "tratado");
  }
  return m;
}

function Marca({ tipo }: { tipo?: string }) {
  if (tipo === "tratado") return <span className="text-emerald-600 dark:text-emerald-400">✓</span>;
  if (tipo === "nao_vendas") return <span className="text-destructive">✗</span>;
  return <span className="text-muted-foreground">-</span>;
}

export function PainelControleTts({
  slug,
  aba,
  dataReferencia,
  itens,
  marcacoes,
  proximo,
  hojeIso,
  mesIso,
  diasNoMes,
}: Props) {
  const router = useRouter();
  const [est, acao, pend] = useActionState(alternarTratadoTts, INICIAL);
  const mapa = mapaMarcacoes(marcacoes);
  const refFmt = dataReferencia
    ? new Date(`${dataReferencia}T12:00:00`).toLocaleDateString("pt-BR")
    : "—";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">
          Referência (ontem): <strong className="text-foreground">{refFmt}</strong>
        </span>
        <span className="text-muted-foreground">Legenda:</span>
        <span className={cn("rounded px-1.5 py-0.5 text-xs", classeDias(0))}>0 vendeu</span>
        <span className={cn("rounded px-1.5 py-0.5 text-xs", classeDias(3))}>1–7 dias</span>
        <span className={cn("rounded px-1.5 py-0.5 text-xs", classeDias(8))}>8+ crítico</span>
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          className="ml-auto"
          onClick={() => router.refresh()}
        >
          Atualizar
        </Button>
      </div>

      {proximo ? (
        <div
          role="status"
          className="flex shrink-0 flex-wrap items-center gap-3 rounded-lg border border-border border-l-4 border-l-primary bg-card px-3 py-2"
        >
          <span className="text-sm font-medium">Próximo TT da vez:</span>
          <span className="font-mono text-base font-bold">{proximo.matricula_vendedor}</span>
          {proximo.dias_sem_vender != null ? (
            <span className="text-sm text-muted-foreground">
              ({proximo.dias_sem_vender} dia(s) sem vender)
            </span>
          ) : null}
        </div>
      ) : null}

      {est.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {est.erro}
        </p>
      ) : null}
      {est.ok ? (
        <p role="status" className="text-sm text-muted-foreground">
          {est.detalhe}
        </p>
      ) : null}

      {aba === "controle" ? (
        itens.length === 0 ? (
          <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            Nenhum TT encontrado nos últimos 2 meses na base OSAB.
          </p>
        ) : (
          <AreaTabela>
            <TabelaOperacional className="min-w-[36rem]">
              <CabecalhoTabela>
                <tr>
                  <Th>Matrícula</Th>
                  <Th>Última venda</Th>
                  <Th className="text-center">Hoje</Th>
                  <Th className="text-right">Dias sem vender</Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {itens.map((item) => {
                  const tipo = mapa.get(`${item.matricula_vendedor}|${hojeIso}`);
                  const ultima = item.ultima_venda
                    ? new Date(`${item.ultima_venda}T12:00:00`).toLocaleDateString("pt-BR")
                    : "—";
                  return (
                    <LinhaTabela key={item.matricula_vendedor}>
                      <Td className="font-mono font-medium">{item.matricula_vendedor}</Td>
                      <Td>{ultima}</Td>
                      <Td className="text-center">
                        <form action={acao}>
                          <input type="hidden" name="slug" value={slug} />
                          <input type="hidden" name="matricula_vendedor" value={item.matricula_vendedor} />
                          <input type="hidden" name="data" value={hojeIso} />
                          <input type="hidden" name="tipo_atual" value={tipo || ""} />
                          <button
                            type="submit"
                            disabled={pend}
                            title="Alternar: — → venda → não vendas → —"
                            className="inline-flex h-control-compact min-w-8 items-center justify-center rounded-md px-2 hover:bg-muted"
                          >
                            <Marca tipo={tipo} />
                          </button>
                        </form>
                      </Td>
                      <Td
                        className={cn(
                          "text-right font-medium tabular-nums",
                          classeDias(item.dias_sem_vender),
                        )}
                      >
                        {item.dias_sem_vender ?? "—"}
                      </Td>
                    </LinhaTabela>
                  );
                })}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        )
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <p className="shrink-0 text-sm text-muted-foreground">
            Clique na célula para alternar: sem marca → venda registrada → não foi possível → sem marca.
            Mês {mesIso}.
          </p>
          {itens.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum TT para o grid.</p>
          ) : (
            <AreaTabela>
              <TabelaOperacional className="text-xs">
                <CabecalhoTabela>
                  <tr>
                    <Th className="sticky left-0 z-20 bg-card px-2">TT</Th>
                    {Array.from({ length: diasNoMes }, (_, i) => (
                      <Th key={i} className="px-1 text-center">
                        {i + 1}
                      </Th>
                    ))}
                  </tr>
                </CabecalhoTabela>
                <tbody>
                  {itens.map((item) => (
                    <LinhaTabela key={item.matricula_vendedor}>
                      <Td className="sticky left-0 bg-card px-2 font-mono font-semibold">
                        {item.matricula_vendedor}
                      </Td>
                      {Array.from({ length: diasNoMes }, (_, i) => {
                        const dia = String(i + 1).padStart(2, "0");
                        const data = `${mesIso}-${dia}`;
                        const tipo = mapa.get(`${item.matricula_vendedor}|${data}`);
                        return (
                          <Td
                            key={data}
                            className={cn(
                              "px-0.5 py-0.5 text-center",
                              tipo === "tratado" && "bg-emerald-500/20",
                              tipo === "nao_vendas" && "bg-destructive/20",
                            )}
                          >
                            <form action={acao}>
                              <input type="hidden" name="slug" value={slug} />
                              <input type="hidden" name="matricula_vendedor" value={item.matricula_vendedor} />
                              <input type="hidden" name="data" value={data} />
                              <input type="hidden" name="tipo_atual" value={tipo || ""} />
                              <button
                                type="submit"
                                disabled={pend}
                                className="inline-flex h-control-compact min-w-[1.5rem] items-center justify-center rounded px-1 hover:bg-muted"
                              >
                                <Marca tipo={tipo} />
                              </button>
                            </form>
                          </Td>
                        );
                      })}
                    </LinhaTabela>
                  ))}
                </tbody>
              </TabelaOperacional>
            </AreaTabela>
          )}
        </div>
      )}
    </div>
  );
}
