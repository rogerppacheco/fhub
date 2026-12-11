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
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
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

      <AreaTabela>
        <TabelaOperacional className="min-w-[900px]">
          <CabecalhoTabela>
            <tr>
              <Th>Cliente</Th>
              <Th>OS</Th>
              <Th>Vendedor</Th>
              <Th>Status fatura</Th>
              <Th>Tratamento</Th>
              <Th className="text-center">Pagas</Th>
              <Th>Ações</Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {contratos.map((c) => {
              const id = Number(c.id);
              return (
                <LinhaTabela key={String(id)}>
                  <Td>
                    <div className="font-medium">{c.cliente_nome || "—"}</div>
                    <div className="text-xs text-muted-foreground">
                      {String(c.id_contrato || c.cpf_cliente || "")}
                    </div>
                  </Td>
                  <Td>{c.ordem_servico || "—"}</Td>
                  <Td>{c.vendedor_nome || "—"}</Td>
                  <Td>
                    <BadgeStatus>{c.status_fatura1_display || "—"}</BadgeStatus>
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
                        className="h-control-compact max-w-[9rem] rounded-md border border-input bg-card px-1 text-xs"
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
                  <Td className="text-center">
                    {c.faturas_pagas ?? 0}/{c.total_faturas ?? 0}
                  </Td>
                  <Td>
                    <div className="flex flex-wrap gap-1">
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
