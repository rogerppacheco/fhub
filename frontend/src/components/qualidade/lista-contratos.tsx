"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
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
  const [estStatus, acaoStatus, pendStatus] = useActionState(atualizarStatusTratamento, INICIAL);
  const [estEnvio, acaoEnvio, pendEnvio] = useActionState(enviarCobrancaContrato, INICIAL);
  const [aberto, setAberto] = useState<number | null>(null);

  if (contratos.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
        Nenhum contrato neste recorte.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {[estStatus, estEnvio].map((est, i) =>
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

      <div className="overflow-x-auto rounded-2xl border border-border bg-card">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="bg-muted/50 text-left">
            <tr>
              <th className="px-3 py-2 font-medium">Cliente</th>
              <th className="px-3 py-2 font-medium">OS</th>
              <th className="px-3 py-2 font-medium">Vendedor</th>
              <th className="px-3 py-2 font-medium">Status fatura</th>
              <th className="px-3 py-2 font-medium">Tratamento</th>
              <th className="px-3 py-2 text-center font-medium">Pagas</th>
              <th className="px-3 py-2 font-medium">Ações</th>
            </tr>
          </thead>
          <tbody>
            {contratos.map((c) => {
              const id = Number(c.id);
              const expandido = aberto === id;
              return (
                <tr key={String(id)} className="border-t border-border align-top">
                  <td className="px-3 py-2">
                    <div className="font-medium">{c.cliente_nome || "—"}</div>
                    <div className="text-xs text-muted-foreground">
                      {String(c.id_contrato || c.cpf_cliente || "")}
                    </div>
                  </td>
                  <td className="px-3 py-2">{c.ordem_servico || "—"}</td>
                  <td className="px-3 py-2">{c.vendedor_nome || "—"}</td>
                  <td className="px-3 py-2">{c.status_fatura1_display || "—"}</td>
                  <td className="px-3 py-2">
                    <form action={acaoStatus} className="flex items-center gap-1">
                      <input type="hidden" name="slug" value={slug} />
                      <input type="hidden" name="contrato_id" value={id} />
                      <select
                        name="status_id"
                        defaultValue={
                          c.status_tratamento_id != null ? String(c.status_tratamento_id) : "sem"
                        }
                        className="max-w-[9rem] rounded border border-border bg-background px-1 py-1 text-xs"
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
                  </td>
                  <td className="px-3 py-2 text-center">
                    {c.faturas_pagas ?? 0}/{c.total_faturas ?? 0}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      <Button
                        type="button"
                        tamanho="pequeno"
                        variante="contorno"
                        onClick={() => setAberto(expandido ? null : id)}
                      >
                        {expandido ? "Fechar" : "Detalhe"}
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
                    {expandido ? (
                      <dl className="mt-2 space-y-1 text-xs text-muted-foreground">
                        <div>
                          <dt className="inline font-medium text-foreground">Status contrato: </dt>
                          <dd className="inline">{c.status_contrato || "—"}</dd>
                        </div>
                        <div>
                          <dt className="inline font-medium text-foreground">Telefone: </dt>
                          <dd className="inline">{String(c.telefone || c.tel_whatsapp || "—")}</dd>
                        </div>
                        <div>
                          <dt className="inline font-medium text-foreground">Tratamento: </dt>
                          <dd className="inline">{c.status_tratamento_nome || "—"}</dd>
                        </div>
                      </dl>
                    ) : null}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
