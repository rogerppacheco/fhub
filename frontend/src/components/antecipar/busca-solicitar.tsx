"use client";

import { useActionState, useState } from "react";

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
import { Drawer } from "@/components/ui/drawer";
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

const CLASSE_SELECT_FORM =
  "h-control-form w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm";

function tipoDoItem(item: Record<string, unknown>) {
  const t = String(item.tipo_disponivel || item.tipo || "antecipacao");
  return t in ROTULO_TIPO ? t : "antecipacao";
}

export function BuscaAntecipar({ slug }: { slug: string }) {
  const [estBusca, acaoBusca, pendBusca] = useActionState(buscarAntecipar, INICIAL);
  const [estSol, acaoSol, pendSol] = useActionState(solicitarAntecipar, INICIAL);
  const [alvo, setAlvo] = useState<Record<string, unknown> | null>(null);
  const [consulta, setConsulta] = useState("");

  const resultados = estBusca.resultados || [];
  const tipo = alvo ? tipoDoItem(alvo) : "antecipacao";
  const vendaId = alvo ? String(alvo.venda_id ?? alvo.id ?? "") : "";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <BarraFiltros ativos={consulta.trim() ? 1 : 0}>
        <form action={acaoBusca} className="flex flex-wrap items-center gap-1.5">
          <input type="hidden" name="slug" value={slug} />
          <Input
            name="q"
            placeholder="OS, CPF ou contrato"
            className="h-control-compact max-w-sm"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
          />
          <Button type="submit" tamanho="pequeno" disabled={pendBusca}>
            {pendBusca ? "Buscando…" : "Buscar"}
          </Button>
        </form>
      </BarraFiltros>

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

      {resultados.length > 0 ? (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Cliente</Th>
                <Th>Tipo</Th>
                <Th>OS</Th>
                <Th>Data</Th>
                <Th>Ação</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {resultados.map((item, i) => {
                const tipoItem = tipoDoItem(item);
                const id = String(item.venda_id ?? item.id ?? "");
                return (
                  <LinhaTabela key={`${id}-${tipoItem}-${i}`}>
                    <Td className="font-medium">
                      {String(item.cliente_nome || item.ordem_servico || item.os || `Venda #${id}`)}
                    </Td>
                    <Td>
                      <BadgeStatus>{ROTULO_TIPO[tipoItem]}</BadgeStatus>
                    </Td>
                    <Td>{String(item.ordem_servico || item.os || "—")}</Td>
                    <Td className="text-muted-foreground">
                      {String(
                        item.data_agendamento ||
                          item.data_instalacao ||
                          item.data_instalacao_fisica ||
                          "—",
                      )}
                    </Td>
                    <Td>
                      <Button
                        type="button"
                        tamanho="pequeno"
                        variante="contorno"
                        onClick={() => setAlvo(item)}
                      >
                        Solicitar
                      </Button>
                    </Td>
                  </LinhaTabela>
                );
              })}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      ) : estBusca.ok ? (
        <p className="text-sm text-muted-foreground">{estBusca.detalhe || "Sem resultados."}</p>
      ) : null}

      <Drawer
        aberto={Boolean(alvo)}
        onAbertoChange={(proximo) => {
          if (!proximo) setAlvo(null);
        }}
        titulo={`Solicitar ${ROTULO_TIPO[tipo]}`}
        subtitulo={
          alvo
            ? String(alvo.cliente_nome || alvo.ordem_servico || alvo.os || `Venda #${vendaId}`)
            : undefined
        }
        tamanho="md"
        rotuloAcao={`Solicitar ${ROTULO_TIPO[tipo]}`}
        formId="form-solicitar-antecipar"
        loading={pendSol}
      >
        {alvo ? (
          <form id="form-solicitar-antecipar" action={acaoSol} className="flex flex-col gap-3">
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
                    className={CLASSE_SELECT_FORM}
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
                  <select name="turno_opcao_2" className={CLASSE_SELECT_FORM} defaultValue="tarde">
                    {TURNOS.map((t) => (
                      <option key={t.valor} value={t.valor}>
                        {t.rotulo}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ) : null}
            <Input
              name={tipo === "instalacao_fisica" ? "descricao_solicitacao" : "observacao"}
              placeholder={
                tipo === "instalacao_fisica"
                  ? "Descrição da solicitação"
                  : tipo === "reparo"
                    ? "Obs. reparo"
                    : "Obs."
              }
            />
          </form>
        ) : null}
      </Drawer>
    </div>
  );
}
