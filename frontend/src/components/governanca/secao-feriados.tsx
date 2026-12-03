"use client";

import { useActionState } from "react";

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
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Feriados / Sazonalidade</h2>
      <SubtabsGovernanca slug={slug} secao="feriados" abas={ABAS} aba={abaAtiva} />

      {abaAtiva === "calendario" ? (
        <div className="flex flex-col gap-4">
          <MensagemEstado
            erro={estFiscal.erro}
            ok={estFiscal.ok}
            detalhe={estFiscal.detalhe}
          />
          <div className="overflow-x-auto rounded-2xl border border-border">
            <table className="w-full min-w-[36rem] text-sm">
              <thead className="border-b border-border bg-muted/40">
                <tr>
                  <th className="px-3 py-2 text-left text-xs text-muted-foreground">Data</th>
                  <th className="px-3 py-2 text-right text-xs text-muted-foreground">Peso VB</th>
                  <th className="px-3 py-2 text-right text-xs text-muted-foreground">Peso Inst.</th>
                  <th className="px-3 py-2 text-left text-xs text-muted-foreground">Feriado</th>
                  <th className="px-3 py-2 text-left text-xs text-muted-foreground">Obs</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border bg-card">
                {diasFiscais.map((d) => (
                  <tr key={String(d.id)}>
                    <td className="px-3 py-2">{String(d.data)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{String(d.peso_venda)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{String(d.peso_instalacao)}</td>
                    <td className="px-3 py-2">{d.feriado ? "Sim" : "Não"}</td>
                    <td className="px-3 py-2 text-muted-foreground">{String(d.observacao || "—")}</td>
                    <td className="px-3 py-2">
                      <form action={acaoFiscal} className="flex flex-wrap items-end gap-1">
                        <input type="hidden" name="slug" value={slug} />
                        <input type="hidden" name="id" value={String(d.id)} />
                        <input type="hidden" name="data" value={String(d.data)} />
                        <Input
                          name="peso_venda"
                          defaultValue={String(d.peso_venda ?? "1")}
                          className="h-8 w-16"
                        />
                        <Input
                          name="peso_instalacao"
                          defaultValue={String(d.peso_instalacao ?? "1")}
                          className="h-8 w-16"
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
                          className="h-8 w-28"
                          placeholder="Obs"
                        />
                        <Button type="submit" tamanho="pequeno" disabled={pendFiscal}>
                          Salvar
                        </Button>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {diasFiscais.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Nenhum dia fiscal neste mês. Crie abaixo ou abra o mês no calendário Django.
            </p>
          ) : null}
          <form action={acaoFiscal} className="flex flex-wrap items-end gap-2 rounded-2xl border border-border bg-card p-3">
            <input type="hidden" name="slug" value={slug} />
            <Input name="data" type="date" required />
            <Input name="peso_venda" placeholder="Peso VB" defaultValue="1" className="w-24" />
            <Input name="peso_instalacao" placeholder="Peso Inst" defaultValue="1" className="w-24" />
            <label className="flex items-center gap-2 text-sm">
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
          <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
            {itens.map((f) => (
              <li
                key={String(f.id)}
                className="flex items-center justify-between gap-2 px-4 py-3 text-sm"
              >
                <span>
                  {String(f.data)} · {String(f.descricao)}
                </span>
                <form action={acaoExcluir}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="id" value={String(f.id)} />
                  <Button
                    type="submit"
                    tamanho="pequeno"
                    variante="contorno"
                    disabled={pendExcluir}
                  >
                    Excluir
                  </Button>
                </form>
              </li>
            ))}
          </ul>
          <form action={acaoSalvar} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="slug" value={slug} />
            <Input name="data" type="date" required />
            <Input name="descricao" placeholder="Descrição" className="max-w-xs" />
            <Button type="submit" tamanho="pequeno" disabled={pendSalvar}>
              Adicionar
            </Button>
          </form>
        </>
      )}
    </div>
  );
}
