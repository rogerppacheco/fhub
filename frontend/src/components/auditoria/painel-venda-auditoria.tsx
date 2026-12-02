"use client";

import Link from "next/link";
import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  alocarAuditoria,
  finalizarAuditoria,
  liberarAuditoria,
} from "@/lib/acoes-auditoria";
import {
  ACAO_INICIAL,
  formatarDataHora,
  formatarDuracao,
  nomeStatusTratamento,
  type LigacaoHistorico,
  type VendaFilaAuditoria,
} from "@/lib/auditoria-modelos";
import {
  nomeDaFormaDePagamento,
  nomeDoPlano,
  type VendaResumo,
} from "@/lib/vendas-modelos";

type Props = {
  slug: string;
  venda: VendaResumo & VendaFilaAuditoria;
  ligacoes: LigacaoHistorico[];
};

function Campo({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div>
      <dt className="text-xs tracking-wide text-muted-foreground uppercase">{rotulo}</dt>
      <dd className="mt-1 text-sm">{valor || "—"}</dd>
    </div>
  );
}

export function PainelVendaAuditoria({ slug, venda, ligacoes }: Props) {
  const [estadoAlocar, acaoAlocar, pendAlocar] = useActionState(alocarAuditoria, ACAO_INICIAL);
  const [estadoLiberar, acaoLiberar, pendLiberar] = useActionState(liberarAuditoria, ACAO_INICIAL);
  const [estadoFinal, acaoFinal, pendFinal] = useActionState(finalizarAuditoria, ACAO_INICIAL);
  const [statusFinal, setStatusFinal] = useState("AUDITADA");
  const [os, setOs] = useState(venda.ordem_servico ?? "");
  const [obs, setObs] = useState(venda.observacoes ?? "");

  const erro = estadoAlocar.erro || estadoLiberar.erro || estadoFinal.erro;
  const ok = estadoAlocar.ok || estadoLiberar.ok || estadoFinal.ok;
  const endereco = [
    venda.logradouro,
    venda.numero_residencia,
    venda.bairro,
    venda.cidade,
    venda.estado,
    venda.cep,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-sm text-muted-foreground">
            <Link href={`/t/${slug}/auditoria`} className="hover:underline">
              ← Voltar à fila
            </Link>
          </p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">
            Auditoria #{venda.id}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {venda.cliente_nome_razao_social || "Cliente"} ·{" "}
            {nomeStatusTratamento(venda)}
            {venda.auditor_atual_nome ? ` · auditor: ${venda.auditor_atual_nome}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <form action={acaoAlocar}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="venda_id" value={venda.id} />
            <Button type="submit" disabled={pendAlocar}>
              {pendAlocar ? "Alocando…" : "Alocar"}
            </Button>
          </form>
          <form action={acaoLiberar}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="venda_id" value={venda.id} />
            <Button type="submit" variante="contorno" disabled={pendLiberar}>
              {pendLiberar ? "Liberando…" : "Liberar"}
            </Button>
          </form>
        </div>
      </div>

      {erro ? (
        <p role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 px-4 py-3 text-sm text-destructive">
          {erro}
        </p>
      ) : null}
      {ok ? (
        <p role="status" className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
          Ação concluída.
        </p>
      ) : null}

      <section className="grid gap-6 rounded-2xl border border-border bg-card p-5 shadow-xs sm:grid-cols-2">
        <dl className="grid gap-4">
          <Campo rotulo="Cliente" valor={venda.cliente_nome_razao_social} />
          <Campo rotulo="CPF/CNPJ" valor={venda.cliente_cpf_cnpj} />
          <Campo rotulo="Nome da mãe" valor={venda.nome_mae} />
          <Campo rotulo="Nascimento" valor={venda.data_nascimento} />
          <Campo rotulo="E-mail" valor={venda.cliente_email} />
        </dl>
        <dl className="grid gap-4">
          <Campo rotulo="Telefone 1" valor={venda.telefone1} />
          <Campo rotulo="Telefone 2" valor={venda.telefone2} />
          <Campo rotulo="Plano" valor={nomeDoPlano(venda)} />
          <Campo rotulo="Pagamento" valor={nomeDaFormaDePagamento(venda)} />
          <Campo rotulo="Endereço" valor={endereco || "—"} />
        </dl>
      </section>

      <section className="rounded-2xl border border-border bg-card p-5 shadow-xs">
        <h2 className="text-base font-semibold">Finalizar auditoria</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Escolha o status de tratamento e, se for cadastrar, informe a O.S.
        </p>
        <form action={acaoFinal} className="mt-4 flex flex-col gap-4">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="venda_id" value={venda.id} />
          <input type="hidden" name="status" value={statusFinal} />

          <div className="flex flex-wrap gap-2">
            {(["AUDITADA", "CADASTRADA", "REPROVADA", "PENDENTE"] as const).map((opcao) => (
              <Button
                key={opcao}
                type="button"
                tamanho="pequeno"
                variante={statusFinal === opcao ? "primario" : "contorno"}
                onClick={() => setStatusFinal(opcao)}
              >
                {opcao}
              </Button>
            ))}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-muted-foreground">O.S.</span>
              <Input
                name="ordem_servico"
                value={os}
                onChange={(e) => setOs(e.target.value)}
                placeholder="08907507 ou 4-212051254235"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm sm:col-span-2">
              <span className="text-muted-foreground">Observações</span>
              <textarea
                name="observacoes"
                value={obs}
                onChange={(e) => setObs(e.target.value)}
                rows={3}
                className="min-h-20 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
              />
            </label>
          </div>

          <div>
            <Button type="submit" variante={statusFinal === "REPROVADA" ? "perigo" : "primario"} disabled={pendFinal}>
              {pendFinal ? "Salvando…" : `Finalizar como ${statusFinal}`}
            </Button>
          </div>
        </form>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-base font-semibold">Ligações desta venda</h2>
        {ligacoes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border px-6 py-8 text-center text-sm text-muted-foreground">
            Nenhuma ligação registrada para esta venda.
          </p>
        ) : (
          <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
                    <th scope="col" className="px-5 py-3 font-medium">
                      Destino
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Status
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Duração
                    </th>
                    <th scope="col" className="px-5 py-3 font-medium">
                      Quando
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {ligacoes.map((ligacao) => (
                    <tr key={ligacao.id} className="border-b border-border last:border-0">
                      <td className="px-5 py-3.5 tabular-nums">
                        {ligacao.numero_destino || "—"}
                      </td>
                      <td className="px-5 py-3.5">{ligacao.status || "—"}</td>
                      <td className="px-5 py-3.5 tabular-nums">
                        {formatarDuracao(ligacao.duracao_segundos)}
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap text-muted-foreground">
                        {formatarDataHora(ligacao.criado_em)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
