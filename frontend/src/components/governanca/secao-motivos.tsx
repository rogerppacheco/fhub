"use client";

import { useActionState } from "react";

import {
  AreaTabela,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { BotaoExcluir } from "@/components/governanca/botao-excluir";
import { MensagemEstado } from "@/components/governanca/mensagem-estado";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  excluirMotivoAusencia,
  salvarMotivoAusencia,
  type EstadoGovernanca,
} from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};

type Props = { slug: string; itens: Array<Record<string, unknown>> };

export function SecaoMotivos({ slug, itens }: Props) {
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(salvarMotivoAusencia, INICIAL);
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirMotivoAusencia, INICIAL);

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">Motivos de Ausência</h2>
      <MensagemEstado
        erro={estSalvar.erro || estExcluir.erro}
        ok={estSalvar.ok || estExcluir.ok}
        detalhe={estSalvar.detalhe || estExcluir.detalhe}
      />
      <form action={acaoSalvar} className="flex flex-wrap items-end gap-2">
        <input type="hidden" name="slug" value={slug} />
        <Input name="motivo" placeholder="Novo motivo" required className="max-w-sm" />
        <label className="flex h-control-form items-center gap-2 text-sm">
          <input type="checkbox" name="gera_desconto" value="1" />
          Gera desconto
        </label>
        <Button type="submit" tamanho="pequeno" disabled={pendSalvar}>
          Adicionar
        </Button>
      </form>
      <AreaTabela className="max-h-[32rem] flex-none">
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Motivo</Th>
              <Th>Desconto</Th>
              <Th>
                <span className="sr-only">Ações</span>
              </Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {itens.map((m) => (
              <LinhaTabela key={String(m.id)}>
                <Td className="font-medium">{String(m.motivo)}</Td>
                <Td>{m.gera_desconto ? "Gera desconto" : "—"}</Td>
                <Td>
                  <div className="flex justify-end">
                    <BotaoExcluir
                      slug={slug}
                      id={String(m.id)}
                      action={acaoExcluir}
                      pendente={pendExcluir}
                      titulo="Excluir motivo"
                      aviso="O motivo de ausência será removido."
                    />
                  </div>
                </Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>
    </div>
  );
}
