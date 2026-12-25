"use client";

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
import { rotuloBonusM10, textoValorBonus } from "@/lib/qualidade-kpis";
import {
  atualizarStatusTratamento,
  enviarCobrancaContrato,
  type EstadoAcaoQualidade,
} from "@/lib/acoes-qualidade";

const INICIAL: EstadoAcaoQualidade = {};

export type StatusTratamentoOpcao = {
  id: number;
  nome: string;
  cor?: string;
};

export type ContratoQualidade = {
  id?: number;
  cliente_nome?: string;
  ordem_servico?: string;
  id_contrato?: string;
  vendedor_nome?: string;
  status_contrato?: string;
  status_fatura1_display?: string;
  status_tratamento_id?: number | null;
  status_tratamento_nome?: string | null;
  faturas_pagas?: number;
  total_faturas?: number;
  status_bonus_m10?: string;
  valor_bonus?: number | null;
  valor_ausente?: boolean;
  valor_estimado_plano?: number | null;
  pode_enviar_cobranca?: boolean;
  motivo_bloqueio_envio?: string;
  telefone?: string;
  [chave: string]: unknown;
};

type Props = {
  slug: string;
  contratos: ContratoQualidade[];
  statusOpcoes: StatusTratamentoOpcao[];
};

export function ListaContratosQualidade({ slug, contratos, statusOpcoes }: Props) {
  const [, acaoStatus, pendStatus] = useActionState(
    async (prev: EstadoAcaoQualidade, fd: FormData) => {
      const res = await atualizarStatusTratamento(prev, fd);
      if (res.ok) toast.success(res.detalhe || "Status de tratamento atualizado.");
      else if (res.erro) toast.error(res.erro);
      return res;
    },
    INICIAL,
  );
  const [, acaoEnvio, pendEnvio] = useActionState(
    async (prev: EstadoAcaoQualidade, fd: FormData) => {
      const res = await enviarCobrancaContrato(prev, fd);
      if (res.ok) toast.success(res.detalhe || "Cobrança enviada.");
      else if (res.erro) toast.error(res.erro);
      return res;
    },
    INICIAL,
  );
  const [aberto, setAberto] = useState<number | null>(null);
  const detalhe = contratos.find((c) => Number(c.id) === aberto) ?? null;

  if (contratos.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        Nenhum contrato neste recorte.
      </p>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">

      <AreaTabela className="hidden md:block">
        <TabelaOperacional className="min-w-0 table-fixed">
          <CabecalhoTabela>
            <tr>
              <Th className="w-[24%]">Cliente</Th>
              <Th className="w-[12%]">OS</Th>
              <Th className="w-[14%]">Vendedor</Th>
              <Th className="w-[13%]">Status fatura</Th>
              <Th className="w-[18%]">Tratamento</Th>
              <Th className="w-[6%] text-center">Pagas</Th>
              <Th className="w-[13%] text-right">Ações</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {contratos.map((c) => {
              const id = Number(c.id);
              return (
                <LinhaTabela key={String(id)}>
                  <Td>
                    <div className="truncate font-medium" title={c.cliente_nome || undefined}>
                      {c.cliente_nome || "—"}
                    </div>
                    <div className="truncate font-mono text-xs text-muted-foreground tabular-nums">
                      {String(c.id_contrato || c.cpf_cliente || "")}
                    </div>
                  </Td>
                  <Td className="truncate font-mono text-xs tabular-nums" title={c.ordem_servico || undefined}>
                    {c.ordem_servico || "—"}
                  </Td>
                  <Td className="truncate" title={c.vendedor_nome || undefined}>
                    {c.vendedor_nome || "—"}
                  </Td>
                  <Td>
                    <BadgeStatus>{c.status_fatura1_display || "—"}</BadgeStatus>
                    {c.valor_ausente ? (
                      <div className="mt-0.5 text-[11px] text-amber-700">
                        Sem valor
                        {c.valor_estimado_plano ? " · Estimado" : ""}
                      </div>
                    ) : null}
                    {c.status_bonus_m10 ? (
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        {rotuloBonusM10(c.status_bonus_m10)}
                        {textoValorBonus(c.valor_bonus)}
                      </div>
                    ) : null}
                  </Td>
                  <Td>
                    <form action={acaoStatus} className="flex items-center gap-1">
                      <input type="hidden" name="slug" value={slug} />
                      <input type="hidden" name="contrato_id" value={id} />
                      <select
                        name="status_id"
                        defaultValue={
                          c.status_tratamento_id != null ? String(c.status_tratamento_id) : "sem"
                        }
                        className="h-control-compact min-w-0 flex-1 rounded-md border border-input bg-card px-1 text-xs"
                        disabled={pendStatus}
                      >
                        <option value="sem">Sem status</option>
                        {statusOpcoes.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.nome}
                          </option>
                        ))}
                      </select>
                      <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendStatus}>
                        OK
                      </Button>
                    </form>
                  </Td>
                  <Td className="text-center tabular-nums">
                    {c.faturas_pagas ?? 0}/{c.total_faturas ?? 0}
                  </Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      <Button
                        type="button"
                        tamanho="pequeno"
                        variante="contorno"
                        onClick={() => setAberto(id)}
                      >
                        Detalhe
                      </Button>
                      <form action={acaoEnvio}>
                        <input type="hidden" name="slug" value={slug} />
                        <input type="hidden" name="contrato_id" value={id} />
                        <Button
                          type="submit"
                          tamanho="pequeno"
                          disabled={pendEnvio || c.pode_enviar_cobranca === false}
                          title={
                            c.pode_enviar_cobranca === false
                              ? String(c.motivo_bloqueio_envio || "Envio bloqueado")
                              : "Enviar cobrança"
                          }
                        >
                          Cobrar
                        </Button>
                      </form>
                    </div>
                  </Td>
                </LinhaTabela>
              );
            })}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
        {contratos.map((c) => {
          const id = Number(c.id);
          return (
            <article
              key={`mob-${id}`}
              className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{c.cliente_nome || "—"}</p>
                  <p className="truncate font-mono text-xs text-muted-foreground tabular-nums">
                    OS {c.ordem_servico || "—"} · {c.faturas_pagas ?? 0}/{c.total_faturas ?? 0} pagas
                  </p>
                </div>
                <BadgeStatus>{c.status_fatura1_display || "—"}</BadgeStatus>
              </div>
              {c.valor_ausente || c.status_bonus_m10 ? (
                <p className="text-[11px] text-muted-foreground">
                  {c.valor_ausente ? `Sem valor${c.valor_estimado_plano ? " · Estimado" : ""}` : ""}
                  {c.valor_ausente && c.status_bonus_m10 ? " · " : ""}
                  {c.status_bonus_m10 ? `${rotuloBonusM10(c.status_bonus_m10)}${textoValorBonus(c.valor_bonus)}` : ""}
                </p>
              ) : null}
              <div className="flex flex-wrap items-center justify-between gap-1.5 border-t border-border/60 pt-2">
                <Button
                  type="button"
                  tamanho="pequeno"
                  variante="contorno"
                  onClick={() => setAberto(id)}
                >
                  Detalhe
                </Button>
                <form action={acaoEnvio}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="contrato_id" value={id} />
                  <Button
                    type="submit"
                    tamanho="pequeno"
                    disabled={pendEnvio || c.pode_enviar_cobranca === false}
                  >
                    Cobrar
                  </Button>
                </form>
              </div>
            </article>
          );
        })}
      </div>

      <Drawer
        aberto={aberto != null && Boolean(detalhe)}
        onAbertoChange={(proximo) => {
          if (!proximo) setAberto(null);
        }}
        titulo={detalhe?.cliente_nome || "Detalhe do contrato"}
        subtitulo={detalhe?.ordem_servico ? `OS ${detalhe.ordem_servico}` : undefined}
        tamanho="md"
        rotuloAcao="Fechar"
        onAcao={() => setAberto(null)}
      >
        {detalhe ? (
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Status contrato</dt>
              <dd>{detalhe.status_contrato || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Telefone</dt>
              <dd>{String(detalhe.telefone || detalhe.tel_whatsapp || "—")}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Tratamento</dt>
              <dd>{detalhe.status_tratamento_nome || "—"}</dd>
            </div>
          </dl>
        ) : null}
      </Drawer>
    </div>
  );
}
