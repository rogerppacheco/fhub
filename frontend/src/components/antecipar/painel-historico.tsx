"use client";

import Link from "next/link";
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
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { registrarRespostaGc, type EstadoAntecipar } from "@/lib/acoes-antecipar";

const INICIAL: EstadoAntecipar = {};

const OPCOES_RESPOSTA = [
  { valor: "solicitado", rotulo: "Solicitado" },
  { valor: "antecipada", rotulo: "Antecipada" },
  { valor: "nao_antecipada", rotulo: "Não antecipada" },
];

const CLASSE_SELECT_FORM =
  "h-control-form w-full min-w-0 rounded-md border border-input bg-card px-3 text-sm";

type Props = {
  slug: string;
  itens: Array<Record<string, unknown>>;
};

export function PainelHistoricoAntecipar({ slug, itens }: Props) {
  const [est, acao, pend] = useActionState(registrarRespostaGc, INICIAL);
  const [alvo, setAlvo] = useState<Record<string, unknown> | null>(null);
  const idAlvo = alvo ? Number(alvo.id) : 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <Button asChild tamanho="pequeno" variante="contorno">
          <Link href={`/t/${slug}/antecipar-instalacao/exportar`}>Exportar histórico</Link>
        </Button>
      </div>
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
      {itens.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum histórico de antecipação.
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                <Th>Cliente</Th>
                <Th>Tipo</Th>
                <Th>Status</Th>
                <Th>Criado</Th>
                <Th>Resposta GC</Th>
                <Th>Ação</Th>
              </tr>
            </CabecalhoTabela>
            <tbody>
              {itens.slice(0, 100).map((item, i) => {
                const id = Number(item.id);
                const temResposta = Boolean(item.resposta_gc);
                const podeRegistrar =
                  Boolean(item.pode_registrar_resposta_gc) && !temResposta && id > 0;
                return (
                  <LinhaTabela key={String(item.id ?? i)}>
                    <Td className="font-medium">
                      {String(
                        item.cliente_nome ||
                          item.os ||
                          item.ordem_servico ||
                          item.venda_id ||
                          `#${item.id ?? i + 1}`,
                      )}
                    </Td>
                    <Td>{String(item.tipo_solicitacao || item.tipo || "—")}</Td>
                    <Td>
                      <BadgeStatus>{String(item.status || "—")}</BadgeStatus>
                    </Td>
                    <Td className="text-muted-foreground">{String(item.criado_em || "—")}</Td>
                    <Td>
                      <BadgeStatus>
                        {String(item.resposta_gc_label || item.resposta_gc || "Sem resposta GC")}
                      </BadgeStatus>
                    </Td>
                    <Td>
                      {podeRegistrar ? (
                        <Button
                          type="button"
                          tamanho="pequeno"
                          variante="contorno"
                          onClick={() => setAlvo(item)}
                        >
                          Registrar
                        </Button>
                      ) : (
                        "—"
                      )}
                    </Td>
                  </LinhaTabela>
                );
              })}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}

      <ModalPadrao
        aberto={Boolean(alvo) && idAlvo > 0}
        onAbertoChange={(proximo) => {
          if (!proximo) setAlvo(null);
        }}
        titulo="Registrar resposta GC"
        subtitulo={
          alvo
            ? String(alvo.cliente_nome || alvo.os || alvo.ordem_servico || alvo.venda_id || "")
            : undefined
        }
        rotuloAcao="Registrar"
        formId="form-resposta-gc"
        loading={pend}
      >
        {alvo && idAlvo > 0 ? (
          <form id="form-resposta-gc" action={acao} className="flex flex-col gap-3">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="id" value={String(idAlvo)} />
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">Resposta GC</span>
              <select name="resposta_gc" required defaultValue="" className={CLASSE_SELECT_FORM}>
                <option value="" disabled>
                  Selecione
                </option>
                {OPCOES_RESPOSTA.map((o) => (
                  <option key={o.valor} value={o.valor}>
                    {o.rotulo}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-xs">
              <span className="text-muted-foreground">Complemento ao vendedor</span>
              <Input name="complemento_mensagem_vendedor" placeholder="Opcional" />
            </label>
          </form>
        ) : null}
      </ModalPadrao>
    </div>
  );
}
