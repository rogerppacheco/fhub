"use client";

import { Search } from "lucide-react";
import { useActionState, useState } from "react";
import { toast } from "sonner";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import {
  buscarAntecipar,
  solicitarAntecipar,
  type EstadoAntecipar,
} from "@/lib/acoes-antecipar";
import { formatarDataBr } from "@/lib/datas";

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
  "h-control-form w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm text-foreground";

function tipoDoItem(item: Record<string, unknown>) {
  const t = String(item.tipo_disponivel || item.tipo || "antecipacao");
  return t in ROTULO_TIPO ? t : "antecipacao";
}

export function BuscaAntecipar({ slug }: { slug: string }) {
  const [alvo, setAlvo] = useState<Record<string, unknown> | null>(null);
  const [consulta, setConsulta] = useState("");
  const [estBusca, acaoBusca, pendBusca] = useActionState(
    async (prev: EstadoAntecipar, fd: FormData) => {
      const r = await buscarAntecipar(prev, fd);
      if (r.erro) toast.error(r.erro);
      return r;
    },
    INICIAL,
  );
  const [, acaoSol, pendSol] = useActionState(
    async (prev: EstadoAntecipar, fd: FormData) => {
      const r = await solicitarAntecipar(prev, fd);
      if (r.ok) {
        toast.success(r.detalhe || "Solicitação enviada com sucesso.");
        setAlvo(null);
      } else if (r.erro) {
        toast.error(r.erro);
      }
      return r;
    },
    INICIAL,
  );

  const resultados = estBusca.resultados || [];
  const tipo = alvo ? tipoDoItem(alvo) : "antecipacao";
  const vendaId = alvo ? String(alvo.venda_id ?? alvo.id ?? "") : "";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <form action={acaoBusca} className="flex shrink-0 flex-wrap items-center gap-1.5">
        <input type="hidden" name="slug" value={slug} />
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            name="q"
            placeholder="OS, CPF ou contrato…"
            aria-label="Buscar por OS, CPF ou contrato"
            className="h-control-compact pl-8"
            value={consulta}
            onChange={(e) => setConsulta(e.target.value)}
          />
        </div>
        <Button type="submit" tamanho="pequeno" disabled={pendBusca}>
          {pendBusca ? "Buscando…" : "Buscar"}
        </Button>
      </form>

      {resultados.length > 0 ? (
        <>
          <ul className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
            {resultados.map((item, i) => {
              const tipoItem = tipoDoItem(item);
              const id = String(item.venda_id ?? item.id ?? "");
              const dataRaw =
                item.data_agendamento || item.data_instalacao || item.data_instalacao_fisica;
              return (
                <li
                  key={`${id}-${tipoItem}-${i}`}
                  className="rounded-lg border border-border bg-card p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {String(item.cliente_nome || item.ordem_servico || item.os || `Venda #${id}`)}
                      </p>
                      <p className="font-mono text-xs text-muted-foreground">
                        OS: {String(item.ordem_servico || item.os || "—")}
                      </p>
                    </div>
                    <BadgeStatus>{ROTULO_TIPO[tipoItem]}</BadgeStatus>
                  </div>
                  <div className="mt-2 flex items-center justify-between border-t border-border/60 pt-2 text-xs">
                    <span className="text-muted-foreground tabular-nums">
                      {dataRaw ? formatarDataBr(String(dataRaw)) : "—"}
                    </span>
                    <Button
                      type="button"
                      tamanho="pequeno"
                      variante="contorno"
                      onClick={() => setAlvo(item)}
                    >
                      Solicitar
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>

          <AreaTabela className="hidden md:block">
            <TabelaOperacional>
              <CabecalhoTabela>
                <tr>
                  <Th>Cliente</Th>
                  <Th className="w-36">Tipo</Th>
                  <Th className="w-36">OS</Th>
                  <Th className="w-32">Data</Th>
                  <Th className="w-28 text-right">Ação</Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {resultados.map((item, i) => {
                  const tipoItem = tipoDoItem(item);
                  const id = String(item.venda_id ?? item.id ?? "");
                  const dataRaw =
                    item.data_agendamento || item.data_instalacao || item.data_instalacao_fisica;
                  return (
                    <LinhaTabela key={`${id}-${tipoItem}-${i}`}>
                      <Td className="font-medium">
                        {String(item.cliente_nome || item.ordem_servico || item.os || `Venda #${id}`)}
                      </Td>
                      <Td>
                        <BadgeStatus>{ROTULO_TIPO[tipoItem]}</BadgeStatus>
                      </Td>
                      <Td className="font-mono text-xs">
                        {String(item.ordem_servico || item.os || "—")}
                      </Td>
                      <Td className="text-xs text-muted-foreground tabular-nums">
                        {dataRaw ? formatarDataBr(String(dataRaw)) : "—"}
                      </Td>
                      <Td className="text-right">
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
        </>
      ) : (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {estBusca.ok
            ? estBusca.detalhe || "Nenhum pedido elegível encontrado."
            : "Informe uma OS, CPF ou contrato para consultar pedidos elegíveis à antecipação ou reparo."}
        </div>
      )}

      <Drawer
        aberto={Boolean(alvo)}
        onAbertoChange={(proximo) => {
          if (!proximo && !pendSol) setAlvo(null);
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
                    : "Observação (opcional)"
              }
            />
          </form>
        ) : null}
      </Drawer>
    </div>
  );
}
