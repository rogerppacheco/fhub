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
import { SubtabsGovernanca } from "@/components/governanca/subtabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  excluirDiaNaoUtil,
  salvarDiaFiscal,
  salvarDiaNaoUtil,
  type EstadoGovernanca,
} from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};

const ABAS = [
  { valor: "lista", rotulo: "Lista de feriados" },
  { valor: "calendario", rotulo: "Calendário de pesos" },
];

type Props = {
  slug: string;
  itens: Array<Record<string, unknown>>;
  diasFiscais: Array<Record<string, unknown>>;
  aba: string;
};

export function SecaoFeriados({ slug, itens, diasFiscais, aba }: Props) {
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(salvarDiaNaoUtil, INICIAL);
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirDiaNaoUtil, INICIAL);
  const [estFiscal, acaoFiscal, pendFiscal] = useActionState(salvarDiaFiscal, INICIAL);
  const abaAtiva = aba === "calendario" ? "calendario" : "lista";

  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">Feriados / Sazonalidade</h2>
      <SubtabsGovernanca slug={slug} secao="feriados" abas={ABAS} aba={abaAtiva} />

      {abaAtiva === "calendario" ? (
        <div className="flex flex-col gap-2">
          <MensagemEstado
            erro={estFiscal.erro}
            ok={estFiscal.ok}
            detalhe={estFiscal.detalhe}
          />
          <AreaTabela className="max-h-[28rem] flex-none">
            <TabelaOperacional>
              <CabecalhoTabela>
                <tr>
                  <Th>Data</Th>
                  <Th className="text-right">Peso VB</Th>
                  <Th className="text-right">Peso Inst.</Th>
                  <Th>Feriado</Th>
                  <Th>Obs</Th>
                  <Th />
                </tr>
              </CabecalhoTabela>
              <tbody>
                {diasFiscais.map((d) => (
                  <LinhaTabela key={String(d.id)}>
                    <Td>{String(d.data)}</Td>
                    <Td className="text-right tabular-nums">{String(d.peso_venda)}</Td>
                    <Td className="text-right tabular-nums">{String(d.peso_instalacao)}</Td>
                    <Td>{d.feriado ? "Sim" : "Não"}</Td>
                    <Td className="text-muted-foreground">{String(d.observacao || "—")}</Td>
                    <Td>
                      <form action={acaoFiscal} className="flex flex-wrap items-end gap-1">
                        <input type="hidden" name="slug" value={slug} />
                        <input type="hidden" name="id" value={String(d.id)} />
                        <input type="hidden" name="data" value={String(d.data)} />
                        <Input
                          name="peso_venda"
                          defaultValue={String(d.peso_venda ?? "1")}
                          className="h-control-compact w-16"
                        />
                        <Input
                          name="peso_instalacao"
                          defaultValue={String(d.peso_instalacao ?? "1")}
                          className="h-control-compact w-16"
                        />
                        <label className="flex items-center gap-1 text-xs">
                          <input
                            type="checkbox"
                            name="feriado"
                            value="1"
                            defaultChecked={Boolean(d.feriado)}
                          />
                          F
                        </label>
                        <Input
                          name="observacao"
                          defaultValue={String(d.observacao || "")}
                          className="h-control-compact w-28"
                          placeholder="Obs"
                        />
                        <Button type="submit" tamanho="pequeno" disabled={pendFiscal}>
                          Salvar
                        </Button>
                      </form>
                    </Td>
                  </LinhaTabela>
                ))}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
          {diasFiscais.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum dia fiscal neste mês. Crie abaixo ou abra o mês no calendário Django.
            </p>
          ) : null}
          <form action={acaoFiscal} className="flex flex-wrap items-end gap-2 rounded-lg border border-border bg-card p-3">
            <input type="hidden" name="slug" value={slug} />
            <Input name="data" type="date" required />
            <Input name="peso_venda" placeholder="Peso VB" defaultValue="1" className="w-24" />
            <Input name="peso_instalacao" placeholder="Peso Inst" defaultValue="1" className="w-24" />
            <label className="flex h-control-form items-center gap-2 text-sm">
              <input type="checkbox" name="feriado" value="1" />
              Feriado
            </label>
            <Input name="observacao" placeholder="Obs" className="max-w-xs" />
            <Button type="submit" tamanho="pequeno" disabled={pendFiscal}>
              Criar dia
            </Button>
          </form>
        </div>
      ) : (
        <>
          <MensagemEstado
            erro={estSalvar.erro || estExcluir.erro}
            ok={estSalvar.ok || estExcluir.ok}
            detalhe={estSalvar.detalhe || estExcluir.detalhe}
          />
          <form action={acaoSalvar} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="slug" value={slug} />
            <Input name="data" type="date" required />
            <Input name="descricao" placeholder="Descrição" className="max-w-xs" />
            <Button type="submit" tamanho="pequeno" disabled={pendSalvar}>
              Adicionar
            </Button>
          </form>
          <AreaTabela className="max-h-[28rem] flex-none">
            <TabelaOperacional>
              <CabecalhoTabela>
                <tr>
                  <Th>Data</Th>
                  <Th>Descrição</Th>
                  <Th>
                    <span className="sr-only">Ações</span>
                  </Th>
                </tr>
              </CabecalhoTabela>
              <tbody>
                {itens.map((f) => (
                  <LinhaTabela key={String(f.id)}>
                    <Td className="whitespace-nowrap">{String(f.data)}</Td>
                    <Td>{String(f.descricao)}</Td>
                    <Td>
                      <div className="flex justify-end">
                        <BotaoExcluir
                          slug={slug}
                          id={String(f.id)}
                          action={acaoExcluir}
                          pendente={pendExcluir}
                          titulo="Excluir feriado"
                          aviso="O dia não útil será removido."
                        />
                      </div>
                    </Td>
                  </LinhaTabela>
                ))}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>
        </>
      )}
    </div>
  );
}
