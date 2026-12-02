"use client";

import { useActionState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { iniciarDebitosNioLote, type EstadoAcaoEsteira } from "@/lib/acoes-esteira";
import { formatarData, type ChurnTratamento } from "@/lib/esteira-modelos";

const INICIAL: EstadoAcaoEsteira = {};

type Props = {
  slug: string;
  dados: ChurnTratamento;
  mesAtual?: string;
  situacaoAtual?: string;
};

export function PainelChurnEsteira({
  slug,
  dados,
  mesAtual = "",
  situacaoAtual = "",
}: Props) {
  const router = useRouter();
  const [pendenteNav, startTransition] = useTransition();
  const [mes, setMes] = useState(mesAtual || dados.mes_referencia || "");
  const [situacao, setSituacao] = useState(situacaoAtual);
  const [estado, acao, pendente] = useActionState(iniciarDebitosNioLote, INICIAL);
  const itens = dados.results ?? [];

  function aplicar() {
    const params = new URLSearchParams({ aba: "churn" });
    if (mes) params.set("mes", mes);
    if (situacao) params.set("situacao", situacao);
    startTransition(() => router.push(`/t/${slug}/esteira?${params}`));
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Mês</span>
          <Input type="month" value={mes} onChange={(e) => setMes(e.target.value)} className="h-9" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Situação Nio</span>
          <select
            className="h-9 rounded-lg border border-border bg-background px-3 text-sm"
            value={situacao}
            onChange={(e) => setSituacao(e.target.value)}
          >
            <option value="">Todas</option>
            <option value="ADIMPLENTE">Adimplente</option>
            <option value="INADIMPLENTE">Inadimplente</option>
            <option value="A_VENCER">A vencer</option>
            <option value="NAO_CONSULTADO">Não consultado</option>
            <option value="ERRO">Erro</option>
          </select>
        </label>
        <Button type="button" tamanho="pequeno" onClick={aplicar} disabled={pendenteNav}>
          Filtrar
        </Button>
        <form action={acao}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="mes" value={mes} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendente}>
            {pendente ? "Consultando…" : "Consultar débitos Nio"}
          </Button>
        </form>
      </div>

      {estado.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {estado.erro}
        </p>
      ) : null}
      {estado.ok ? (
        <p role="status" className="text-sm text-muted-foreground">
          {estado.detalhe || "Consulta iniciada."}
        </p>
      ) : null}

      {(dados.ranking?.length ?? 0) > 0 ? (
        <div className="flex flex-wrap gap-2">
          {dados.ranking!.map((r, i) => (
            <span key={i} className="rounded-md bg-muted px-2 py-1 text-xs">
              {r.vendedor_nome || "—"}: {r.qtd ?? 0}
            </span>
          ))}
        </div>
      ) : null}

      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhum churn neste filtro.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card">
          <table className="min-w-full text-sm">
            <thead className="border-b border-border bg-muted/40 text-xs text-muted-foreground uppercase">
              <tr>
                <th className="px-3 py-2 text-left">Cliente</th>
                <th className="px-3 py-2 text-left">OS</th>
                <th className="px-3 py-2 text-left">Vendedor</th>
                <th className="px-3 py-2 text-left">Status</th>
                <th className="px-3 py-2 text-left">Retirada</th>
                <th className="px-3 py-2 text-left">Nio</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {itens.map((item, i) => (
                <tr key={item.id ?? i}>
                  <td className="px-3 py-2">
                    <p className="font-medium">{item.cliente_nome || "—"}</p>
                    <p className="text-xs text-muted-foreground">{item.cpf_cnpj || "—"}</p>
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">{item.os || "—"}</td>
                  <td className="px-3 py-2">{item.vendedor_nome || "—"}</td>
                  <td className="px-3 py-2">{item.status_esteira || "—"}</td>
                  <td className="px-3 py-2">{formatarData(item.dt_retirada)}</td>
                  <td className="px-3 py-2">
                    <p>{item.situacao_nio || "—"}</p>
                    {item.debito ? (
                      <p className="text-xs text-muted-foreground">
                        venc. {item.debito.qtd_vencidas ?? 0} / R${" "}
                        {Number(item.debito.valor_vencido ?? 0).toFixed(2)}
                      </p>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
