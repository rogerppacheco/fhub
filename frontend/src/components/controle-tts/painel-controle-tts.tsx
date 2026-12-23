"use client";

import { ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { toast } from "sonner";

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
import { formatarDataBr } from "@/lib/datas";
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

type Paginacao = {
  total: number;
  pagina: number;
  tamanhoPagina: number;
  totalPaginas: number;
};

type Props = {
  slug: string;
  aba: "controle" | "mes";
  busca: string;
  dataReferencia: string;
  itens: Item[];
  marcacoes: Marcacao[];
  proximo: Item | null;
  hojeIso: string;
  mesIso: string;
  diasNoMes: number;
  paginacao: Paginacao;
};

export function BotaoAtualizarTts() {
  const router = useRouter();
  return (
    <Button
      type="button"
      tamanho="pequeno"
      variante="contorno"
      onClick={() => {
        router.refresh();
        toast.info("Lista de TTs atualizada.");
      }}
    >
      <RefreshCw className="size-3.5" aria-hidden="true" />
      Atualizar
    </Button>
  );
}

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
  return <span className="text-muted-foreground">—</span>;
}

function hrefTts(slug: string, aba: "controle" | "mes", q: string, page: number) {
  const sp = new URLSearchParams();
  if (aba === "mes") sp.set("aba", "mes");
  if (q) sp.set("q", q);
  if (page > 1) sp.set("page", String(page));
  const qs = sp.toString();
  return qs ? `/t/${slug}/controle-tts?${qs}` : `/t/${slug}/controle-tts`;
}

export function PainelControleTts({
  slug,
  aba,
  busca,
  dataReferencia,
  itens,
  marcacoes,
  proximo,
  hojeIso,
  mesIso,
  diasNoMes,
  paginacao,
}: Props) {
  const [, acao, pend] = useActionState(
    async (prev: EstadoControleTts, fd: FormData) => {
      const r = await alternarTratadoTts(prev, fd);
      if (r.ok) toast.success(r.detalhe || "Marcação atualizada.");
      else if (r.erro) toast.error(r.erro);
      return r;
    },
    INICIAL,
  );
  const mapa = mapaMarcacoes(marcacoes);
  const refFmt = formatarDataBr(dataReferencia);
  const inicio =
    paginacao.total > 0 ? (paginacao.pagina - 1) * paginacao.tamanhoPagina + 1 : 0;
  const fim = Math.min(paginacao.total, paginacao.pagina * paginacao.tamanhoPagina);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted-foreground">
            Ref.: <strong className="text-foreground tabular-nums">{refFmt}</strong>
          </span>
          <span className={cn("rounded px-1.5 py-0.5 font-medium", classeDias(0))}>0 vendeu</span>
          <span className={cn("rounded px-1.5 py-0.5 font-medium", classeDias(3))}>1–7 dias</span>
          <span className={cn("rounded px-1.5 py-0.5 font-medium", classeDias(8))}>8+ crítico</span>
        </div>

        {proximo ? (
          <div
            role="status"
            className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-accent/40 px-2 py-0.5 text-xs"
          >
            <span className="text-muted-foreground">Próximo TT:</span>
            <strong className="font-mono text-foreground">{proximo.matricula_vendedor}</strong>
            {proximo.dias_sem_vender != null ? (
              <span className="text-muted-foreground tabular-nums">
                ({proximo.dias_sem_vender}d)
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {aba === "controle" ? (
        itens.length === 0 ? (
          <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
            {busca
              ? `Nenhum TT encontrado para “${busca}”.`
              : "Nenhum TT encontrado nos últimos 2 meses na base OSAB."}
          </div>
        ) : (
          <>
            <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
              {itens.map((item) => {
                const tipo = mapa.get(`${item.matricula_vendedor}|${hojeIso}`);
                return (
                  <li
                    key={item.matricula_vendedor}
                    className="rounded-lg border border-border bg-card p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-sm font-semibold">{item.matricula_vendedor}</p>
                        <p className="text-xs text-muted-foreground tabular-nums">
                          Última venda: {formatarDataBr(item.ultima_venda)}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "rounded px-2 py-0.5 text-xs font-medium tabular-nums",
                          classeDias(item.dias_sem_vender),
                        )}
                      >
                        {item.dias_sem_vender != null ? `${item.dias_sem_vender} dia(s)` : "—"}
                      </span>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-2 text-xs">
                      <span className="text-muted-foreground">Marcação de hoje</span>
                      <form action={acao}>
                        <input type="hidden" name="slug" value={slug} />
                        <input
                          type="hidden"
                          name="matricula_vendedor"
                          value={item.matricula_vendedor}
                        />
                        <input type="hidden" name="data" value={hojeIso} />
                        <input type="hidden" name="tipo_atual" value={tipo || ""} />
                        <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pend}>
                          <Marca tipo={tipo} />
                          <span>
                            {tipo === "tratado"
                              ? "Venda"
                              : tipo === "nao_vendas"
                                ? "Sem vendas"
                                : "Marcar"}
                          </span>
                        </Button>
                      </form>
                    </div>
                  </li>
                );
              })}
            </ul>

            <AreaTabela className="hidden md:block">
              <TabelaOperacional className="min-w-[36rem]">
                <CabecalhoTabela>
                  <tr>
                    <Th>Matrícula</Th>
                    <Th className="w-36">Última venda</Th>
                    <Th className="w-28 text-center">Hoje</Th>
                    <Th className="w-36 text-right">Dias sem vender</Th>
                  </tr>
                </CabecalhoTabela>
                <tbody>
                  {itens.map((item) => {
                    const tipo = mapa.get(`${item.matricula_vendedor}|${hojeIso}`);
                    return (
                      <LinhaTabela key={item.matricula_vendedor}>
                        <Td className="font-mono font-medium">{item.matricula_vendedor}</Td>
                        <Td className="text-xs text-muted-foreground tabular-nums">
                          {formatarDataBr(item.ultima_venda)}
                        </Td>
                        <Td className="text-center">
                          <form action={acao}>
                            <input type="hidden" name="slug" value={slug} />
                            <input
                              type="hidden"
                              name="matricula_vendedor"
                              value={item.matricula_vendedor}
                            />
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
          </>
        )
      ) : itens.length === 0 ? (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {busca ? `Nenhum TT encontrado para “${busca}”.` : "Nenhum TT disponível para o mês."}
        </div>
      ) : (
        <AreaTabela>
          <TabelaOperacional className="text-xs">
            <CabecalhoTabela>
              <tr>
                <Th className="sticky left-0 z-20 bg-card px-2">TT ({mesIso})</Th>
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
                          <input
                            type="hidden"
                            name="matricula_vendedor"
                            value={item.matricula_vendedor}
                          />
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

      {paginacao.total > 0 ? (
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Mostrando {inicio}–{fim} de {paginacao.total} · pág. {paginacao.pagina}/
            {paginacao.totalPaginas}
          </span>
          <div className="flex items-center gap-1.5">
            <Button asChild tamanho="pequeno" variante="contorno" disabled={paginacao.pagina <= 1}>
              <Link
                href={hrefTts(slug, aba, busca, Math.max(1, paginacao.pagina - 1))}
                aria-disabled={paginacao.pagina <= 1}
                className={paginacao.pagina <= 1 ? "pointer-events-none opacity-50" : undefined}
              >
                <ChevronLeft className="size-3.5" aria-hidden="true" />
                Anterior
              </Link>
            </Button>
            <Button
              asChild
              tamanho="pequeno"
              variante="contorno"
              disabled={paginacao.pagina >= paginacao.totalPaginas}
            >
              <Link
                href={hrefTts(
                  slug,
                  aba,
                  busca,
                  Math.min(paginacao.totalPaginas, paginacao.pagina + 1),
                )}
                aria-disabled={paginacao.pagina >= paginacao.totalPaginas}
                className={
                  paginacao.pagina >= paginacao.totalPaginas
                    ? "pointer-events-none opacity-50"
                    : undefined
                }
              >
                Próxima
                <ChevronRight className="size-3.5" aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </footer>
      ) : null}
    </div>
  );
}
