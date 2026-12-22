"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { Button } from "@/components/ui/button";
import {
  agendarBoasVindas,
  enviarUmBoasVindas,
  salvarStatusBoasVindas,
  type EstadoAcaoBoasVindas,
} from "@/lib/acoes-boas-vindas";
import { hojeIsoSP } from "@/lib/datas";

const INICIAL: EstadoAcaoBoasVindas = {};

type Props = {
  slug: string;
  aba: "instalacoes" | "retornos";
  data: string;
  itens: Array<Record<string, unknown>>;
  statusOpcoes: Array<{ codigo: string; nome: string }>;
  filaStatus: Record<string, unknown> | null;
};

function dataHoje() {
  return hojeIsoSP();
}

export function PainelBoasVindas({
  slug,
  aba,
  data,
  itens,
  statusOpcoes,
  filaStatus,
}: Props) {
  const router = useRouter();
  const [estAg, acaoAg, pendAg] = useActionState(agendarBoasVindas, INICIAL);
  const [estEnv, acaoEnv, pendEnv] = useActionState(enviarUmBoasVindas, INICIAL);
  const [estSt, acaoSt, pendSt] = useActionState(salvarStatusBoasVindas, INICIAL);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {aba === "instalacoes" ? (
        <>
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            <form action={acaoAg}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="data" value={data} />
              <Button type="submit" tamanho="pequeno" disabled={pendAg}>
                {pendAg ? "Agendando…" : "Agendar fila"}
              </Button>
            </form>
            <form action={acaoEnv}>
              <input type="hidden" name="slug" value={slug} />
              <input type="hidden" name="data" value={data} />
              <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendEnv}>
                {pendEnv ? "Enviando…" : "Enviar 1 agora"}
              </Button>
            </form>
            {filaStatus ? (
              <p className="text-sm text-muted-foreground">
                Fila: pendentes {String(filaStatus.pendentes ?? "—")} · enviados{" "}
                {String(filaStatus.enviados ?? "—")} · erros {String(filaStatus.erros ?? "—")}
              </p>
            ) : null}
          </div>
          <BarraFiltros ativos={data !== dataHoje() ? 1 : 0}>
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">Data instalação</span>
              <input
                type="date"
                className="h-control-compact rounded-md border border-input bg-card px-2 text-sm"
                defaultValue={data}
                onChange={(e) =>
                  router.push(`/t/${slug}/boas-vindas?data=${e.target.value}`)
                }
              />
            </label>
          </BarraFiltros>
        </>
      ) : null}

      {[estAg, estEnv, estSt].map((est, i) =>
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

      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {aba === "retornos" ? "Nenhum retorno de boas-vindas." : "Nenhuma instalação na fila."}
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Cliente</Th>
                <Th>Status</Th>
                <Th>Detalhe</Th>
                {aba === "retornos" ? <Th>Ação</Th> : null}
              </tr>
            </CabecalhoTabela>
            <tbody>
              {itens.slice(0, 100).map((item, i) => {
                const id = Number(item.id);
                const statusAtual =
                  (item.status as { codigo?: string } | undefined)?.codigo ||
                  String(item.status_codigo || item.status_boas_vindas || "");
                const statusTexto = String(
                  item.status_nome || item.status_boas_vindas || statusAtual || "—",
                );
                return (
                  <LinhaTabela key={String(item.id ?? `${item.telefone}-${i}`)}>
                    <Td>
                      <div className="font-medium">
                        {String(
                          item.cliente_nome || item.telefone || `Registro #${item.id ?? i}`,
                        )}
                      </div>
                      {aba === "retornos" && Array.isArray(item.mensagens) ? (
                        <ul className="mt-1 max-h-16 space-y-0.5 overflow-y-auto text-xs text-muted-foreground">
                          {(item.mensagens as Array<Record<string, unknown>>).slice(-5).map((m, j) => (
                            <li key={j}>
                              {String(m.direcao || "")}: {String(m.texto || "").slice(0, 120)}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </Td>
                    <Td>
                      <BadgeStatus>{statusTexto}</BadgeStatus>
                    </Td>
                    <Td className="text-xs text-muted-foreground">
                      {[item.data_instalacao, item.data_envio]
                        .filter(Boolean)
                        .map(String)
                        .join(" · ") || "—"}
                      {item.venda_id ? ` · venda ${item.venda_id}` : ""}
                    </Td>
                    {aba === "retornos" ? (
                      <Td>
                        {Number.isFinite(id) && id > 0 && statusOpcoes.length > 0 ? (
                          <form action={acaoSt} className="flex flex-wrap items-center gap-1.5">
                            <input type="hidden" name="slug" value={slug} />
                            <input type="hidden" name="id" value={id} />
                            <select
                              name="status_codigo"
                              defaultValue={statusAtual}
                              className="h-control-compact rounded-md border border-input bg-card px-2 text-xs"
                              disabled={pendSt}
                            >
                              {statusOpcoes.map((s) => (
                                <option key={s.codigo} value={s.codigo}>
                                  {s.nome}
                                </option>
                              ))}
                            </select>
                            <Button type="submit" tamanho="pequeno" disabled={pendSt}>
                              Salvar
                            </Button>
                          </form>
                        ) : (
                          "—"
                        )}
                      </Td>
                    ) : null}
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
