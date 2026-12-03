"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  buscarAntecipar,
  solicitarAntecipar,
  type EstadoAntecipar,
} from "@/lib/acoes-antecipar";

const INICIAL: EstadoAntecipar = {};

const ROTULO_TIPO: Record<string, string> = {
  antecipacao: "Antecipação",
  reparo: "Reparo",
  instalacao_fisica: "Instalação física",
};

const TURNOS = [
  { valor: "manha", rotulo: "Manhã" },
  { valor: "tarde", rotulo: "Tarde" },
];

function tipoDoItem(item: Record<string, unknown>) {
  const t = String(item.tipo_disponivel || item.tipo || "antecipacao");
  return t in ROTULO_TIPO ? t : "antecipacao";
}

export function BuscaAntecipar({ slug }: { slug: string }) {
  const [estBusca, acaoBusca, pendBusca] = useActionState(buscarAntecipar, INICIAL);
  const [estSol, acaoSol, pendSol] = useActionState(solicitarAntecipar, INICIAL);

  return (
    <div className="flex flex-col gap-4">
      <form action={acaoBusca} className="flex flex-wrap gap-2">
        <input type="hidden" name="slug" value={slug} />
        <Input name="q" placeholder="OS, CPF ou contrato" className="max-w-sm" />
        <Button type="submit" tamanho="pequeno" disabled={pendBusca}>
          {pendBusca ? "Buscando…" : "Buscar"}
        </Button>
      </form>

      {estBusca.erro || estSol.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {estBusca.erro || estSol.erro}
        </p>
      ) : null}
      {estSol.ok ? (
        <p role="status" className="text-sm text-muted-foreground">
          {estSol.detalhe}
        </p>
      ) : null}

      {(estBusca.resultados || []).length > 0 ? (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {(estBusca.resultados || []).map((item, i) => {
            const tipo = tipoDoItem(item);
            const vendaId = String(item.venda_id ?? item.id ?? "");
            return (
              <li key={`${vendaId}-${tipo}-${i}`} className="flex flex-col gap-3 px-4 py-3 text-sm">
                <div>
                  <p className="font-medium">
                    {String(item.cliente_nome || item.ordem_servico || item.os || `Venda #${vendaId}`)}
                  </p>
                  <p className="text-muted-foreground">
                    {[
                      ROTULO_TIPO[tipo],
                      item.ordem_servico || item.os,
                      item.data_agendamento || item.data_instalacao || item.data_instalacao_fisica,
                    ]
                      .filter(Boolean)
                      .map(String)
                      .join(" · ")}
                  </p>
                </div>
                <form action={acaoSol} className="flex flex-col gap-2">
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="venda_id" value={vendaId} />
                  <input type="hidden" name="tipo" value={tipo} />
                  {tipo === "reparo" ? (
                    <div className="grid gap-2 sm:grid-cols-2">
                      <label className="flex flex-col gap-1 text-xs">
                        <span className="text-muted-foreground">Data opção 1</span>
                        <Input name="data_opcao_1" type="date" required />
                      </label>
                      <label className="flex flex-col gap-1 text-xs">
                        <span className="text-muted-foreground">Turno 1</span>
                        <select
                          name="turno_opcao_1"
                          required
                          className="h-11 rounded-lg border border-border bg-background px-2 text-sm"
                          defaultValue="manha"
                        >
                          {TURNOS.map((t) => (
                            <option key={t.valor} value={t.valor}>
                              {t.rotulo}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 text-xs">
                        <span className="text-muted-foreground">Data opção 2</span>
                        <Input name="data_opcao_2" type="date" />
                      </label>
                      <label className="flex flex-col gap-1 text-xs">
                        <span className="text-muted-foreground">Turno 2</span>
                        <select
                          name="turno_opcao_2"
                          className="h-11 rounded-lg border border-border bg-background px-2 text-sm"
                          defaultValue="tarde"
                        >
                          {TURNOS.map((t) => (
                            <option key={t.valor} value={t.valor}>
                              {t.rotulo}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                  ) : null}
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      name={tipo === "instalacao_fisica" ? "descricao_solicitacao" : "observacao"}
                      placeholder={
                        tipo === "instalacao_fisica"
                          ? "Descrição da solicitação"
                          : tipo === "reparo"
                            ? "Obs. reparo"
                            : "Obs."
                      }
                      className="min-w-[12rem] flex-1"
                    />
                    <Button type="submit" tamanho="pequeno" disabled={pendSol}>
                      Solicitar {ROTULO_TIPO[tipo]}
                    </Button>
                  </div>
                </form>
              </li>
            );
          })}
        </ul>
      ) : estBusca.ok ? (
        <p className="text-sm text-muted-foreground">{estBusca.detalhe || "Sem resultados."}</p>
      ) : null}
    </div>
  );
}
