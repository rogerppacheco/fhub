"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { sincronizarLigacoesLote } from "@/lib/acoes-auditoria";
import {
  ACAO_INICIAL,
  formatarDataHora,
  formatarDuracao,
  type HistoricoLigacoes,
} from "@/lib/auditoria-modelos";

type Props = {
  slug: string;
  historico: HistoricoLigacoes;
  buscaInicial?: string;
};

export function PainelLigacoes({ slug, historico, buscaInicial = "" }: Props) {
  const router = useRouter();
  const [pendenteNav, startTransition] = useTransition();
  const [busca, setBusca] = useState(buscaInicial);
  const [estado, acao, pendenteSync] = useActionState(sincronizarLigacoesLote, ACAO_INICIAL);

  function aplicarBusca(evento: React.FormEvent) {
    evento.preventDefault();
    const params = new URLSearchParams({ aba: "ligacoes" });
    if (busca.trim()) params.set("q", busca.trim());
    startTransition(() => {
      router.push(`/t/${slug}/auditoria?${params}`);
    });
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <form onSubmit={aplicarBusca} className="flex w-full gap-2 sm:max-w-md">
          <Input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Cliente, CPF, telefone ou pedido"
            aria-label="Buscar ligações"
            className="h-10"
          />
          <Button type="submit" variante="contorno" disabled={pendenteNav}>
            Buscar
          </Button>
        </form>
        <form action={acao} className="sm:ml-auto">
          <input type="hidden" name="slug" value={slug} />
          <Button type="submit" variante="contorno" disabled={pendenteSync}>
            {pendenteSync ? "Sincronizando…" : "Sync lote"}
          </Button>
        </form>
      </div>

      {estado.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {estado.erro}
        </p>
      ) : null}
      {estado.ok ? (
        <p role="status" className="text-sm text-success">
          Sincronização solicitada.
        </p>
      ) : null}

      <p className="text-sm text-muted-foreground">
        {historico.count} ligação(ões)
        {historico.data_inicio && historico.data_fim
          ? ` · ${historico.data_inicio} a ${historico.data_fim}`
          : ""}
        {historico.total_pages > 1
          ? ` · página ${historico.page}/${historico.total_pages}`
          : ""}
      </p>

      {historico.results.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          Nenhuma ligação encontrada neste período.
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Cliente
                  </th>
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
                    Auditor
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Quando
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Gravação
                  </th>
                </tr>
              </thead>
              <tbody>
                {historico.results.map((ligacao) => (
                  <tr key={ligacao.id} className="border-b border-border last:border-0">
                    <td className="px-5 py-3.5">
                      {ligacao.venda_id ? (
                        <Link
                          href={`/t/${slug}/auditoria/${ligacao.venda_id}`}
                          className="font-medium hover:underline"
                        >
                          {ligacao.cliente_nome || `#${ligacao.venda_id}`}
                        </Link>
                      ) : (
                        <span className="font-medium">{ligacao.cliente_nome || "—"}</span>
                      )}
                      <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">
                        {ligacao.cliente_cpf_cnpj || "—"}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 tabular-nums">
                      {ligacao.numero_destino || "—"}
                    </td>
                    <td className="px-5 py-3.5">{ligacao.status || "—"}</td>
                    <td className="px-5 py-3.5 tabular-nums">
                      {formatarDuracao(ligacao.duracao_segundos)}
                    </td>
                    <td className="px-5 py-3.5 text-muted-foreground">
                      {ligacao.auditor || "—"}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap text-muted-foreground">
                      {formatarDataHora(ligacao.criado_em)}
                    </td>
                    <td className="px-5 py-3.5">
                      {ligacao.link_gravacao_onedrive || ligacao.link_gravacao_provedor ? (
                        <a
                          href={
                            ligacao.link_gravacao_onedrive ||
                            ligacao.link_gravacao_provedor ||
                            "#"
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="text-sm font-medium hover:underline"
                        >
                          Ouvir
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
