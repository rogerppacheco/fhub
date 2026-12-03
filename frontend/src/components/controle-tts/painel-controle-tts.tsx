"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";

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
  if (tipo === "tratado") return <span className="text-emerald-600">✓</span>;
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
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3 text-sm">
        <span className="text-muted-foreground">
          Referência (ontem): <strong className="text-foreground">{refFmt}</strong>
        </span>
        <span className="text-muted-foreground">Legenda:</span>
        <span className={cn("rounded px-1.5 py-0.5 text-xs", classeDias(0))}>0 vendeu</span>
        <span className={cn("rounded px-1.5 py-0.5 text-xs", classeDias(3))}>1–7 dias</span>
        <span className={cn("rounded px-1.5 py-0.5 text-xs", classeDias(8))}>8+ crítico</span>
        <Button type="button" tamanho="pequeno" variante="contorno" onClick={() => router.refresh()}>
          Atualizar
        </Button>
      </div>

      {proximo ? (
        <div
          role="status"
          className="flex flex-wrap items-center gap-3 rounded-2xl border border-border border-l-4 border-l-primary bg-card px-4 py-3"
        >
          <span className="text-sm font-medium">Próximo TT da vez:</span>
          <span className="font-mono text-lg font-bold">{proximo.matricula_vendedor}</span>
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
          <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
            Nenhum TT encontrado nos últimos 2 meses na base OSAB.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="border-b border-border bg-muted/40">
                <tr>
                  <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    Matrícula
                  </th>
                  <th className="px-3 py-2 text-left text-xs font-medium text-muted-foreground">
                    Última venda
                  </th>
                  <th className="px-3 py-2 text-center text-xs font-medium text-muted-foreground">
                    Hoje
                  </th>
                  <th className="px-3 py-2 text-right text-xs font-medium text-muted-foreground">
                    Dias sem vender
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {itens.map((item) => {
                  const tipo = mapa.get(`${item.matricula_vendedor}|${hojeIso}`);
                  const ultima = item.ultima_venda
                    ? new Date(`${item.ultima_venda}T12:00:00`).toLocaleDateString("pt-BR")
                    : "—";
                  return (
                    <tr key={item.matricula_vendedor}>
                      <td className="px-3 py-2 font-mono font-medium">{item.matricula_vendedor}</td>
                      <td className="px-3 py-2">{ultima}</td>
                      <td className="px-3 py-2 text-center">
                        <form action={acao}>
                          <input type="hidden" name="slug" value={slug} />
                          <input type="hidden" name="matricula_vendedor" value={item.matricula_vendedor} />
                          <input type="hidden" name="data" value={hojeIso} />
                          <input type="hidden" name="tipo_atual" value={tipo || ""} />
                          <button
                            type="submit"
                            disabled={pend}
                            title="Alternar: — → venda → não vendas → —"
                            className="rounded-md px-2 py-1 hover:bg-muted"
                          >
                            <Marca tipo={tipo} />
                          </button>
                        </form>
                      </td>
                      <td
                        className={cn(
                          "px-3 py-2 text-right tabular-nums font-medium",
                          classeDias(item.dias_sem_vender),
                        )}
                      >
                        {item.dias_sem_vender ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-muted-foreground">
            Clique na célula para alternar: sem marca → venda registrada → não foi possível → sem marca.
            Mês {mesIso}.
          </p>
          {itens.length === 0 ? (
            <p className="text-sm text-muted-foreground">Nenhum TT para o grid.</p>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-border">
              <table className="w-full text-xs">
                <thead className="border-b border-border bg-muted/40">
                  <tr>
                    <th className="sticky left-0 bg-muted/40 px-2 py-1 text-left">TT</th>
                    {Array.from({ length: diasNoMes }, (_, i) => (
                      <th key={i} className="px-1 py-1 text-center font-medium text-muted-foreground">
                        {i + 1}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border bg-card">
                  {itens.map((item) => (
                    <tr key={item.matricula_vendedor}>
                      <td className="sticky left-0 bg-card px-2 py-1 font-mono font-semibold">
                        {item.matricula_vendedor}
                      </td>
                      {Array.from({ length: diasNoMes }, (_, i) => {
                        const dia = String(i + 1).padStart(2, "0");
                        const data = `${mesIso}-${dia}`;
                        const tipo = mapa.get(`${item.matricula_vendedor}|${data}`);
                        return (
                          <td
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
                                className="min-w-[1.5rem] rounded px-1 py-0.5 hover:bg-muted"
                              >
                                <Marca tipo={tipo} />
                              </button>
                            </form>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
