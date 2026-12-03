"use client";

import { useActionState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import {
  agendarBoasVindas,
  enviarUmBoasVindas,
  salvarStatusBoasVindas,
  type EstadoAcaoBoasVindas,
} from "@/lib/acoes-boas-vindas";

const INICIAL: EstadoAcaoBoasVindas = {};

type Props = {
  slug: string;
  aba: "instalacoes" | "retornos";
  data: string;
  itens: Array<Record<string, unknown>>;
  statusOpcoes: Array<{ codigo: string; nome: string }>;
  filaStatus: Record<string, unknown> | null;
};

export function PainelBoasVindas({
  slug,
  aba,
  data,
  itens,
  statusOpcoes,
  filaStatus,
}: Props) {
  const router = useRouter();
  const [estAg, acaoAg, pendAg] = useActionState(agendarBoasVindas, INICIAL);
  const [estEnv, acaoEnv, pendEnv] = useActionState(enviarUmBoasVindas, INICIAL);
  const [estSt, acaoSt, pendSt] = useActionState(salvarStatusBoasVindas, INICIAL);

  return (
    <div className="flex flex-col gap-4">
      {aba === "instalacoes" ? (
        <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-border bg-card p-3">
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Data instalação</span>
            <input
              type="date"
              className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm"
              defaultValue={data}
              onChange={(e) =>
                router.push(`/t/${slug}/boas-vindas?data=${e.target.value}`)
              }
            />
          </label>
          <form action={acaoAg}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="data" value={data} />
            <Button type="submit" tamanho="pequeno" disabled={pendAg}>
              {pendAg ? "Agendando…" : "Agendar fila"}
            </Button>
          </form>
          <form action={acaoEnv}>
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="data" value={data} />
            <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendEnv}>
              {pendEnv ? "Enviando…" : "Enviar 1 agora"}
            </Button>
          </form>
          {filaStatus ? (
            <p className="text-sm text-muted-foreground">
              Fila: pendentes {String(filaStatus.pendentes ?? "—")} · enviados{" "}
              {String(filaStatus.enviados ?? "—")} · erros {String(filaStatus.erros ?? "—")}
            </p>
          ) : null}
        </div>
      ) : null}

      {[estAg, estEnv, estSt].map((est, i) =>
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

      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
          {aba === "retornos" ? "Nenhum retorno de boas-vindas." : "Nenhuma instalação na fila."}
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {itens.slice(0, 100).map((item, i) => {
            const id = Number(item.id);
            const statusAtual =
              (item.status as { codigo?: string } | undefined)?.codigo ||
              String(item.status_codigo || item.status_boas_vindas || "");
            return (
              <li
                key={String(item.id ?? `${item.telefone}-${i}`)}
                className="flex flex-col gap-2 px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="font-medium">
                    {String(
                      item.cliente_nome || item.telefone || `Registro #${item.id ?? i}`,
                    )}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {[item.status_nome || item.status_boas_vindas, item.data_instalacao, item.data_envio]
                      .filter(Boolean)
                      .map(String)
                      .join(" · ") || "—"}
                    {item.venda_id ? ` · venda ${item.venda_id}` : ""}
                  </div>
                  {aba === "retornos" && Array.isArray(item.mensagens) ? (
                    <ul className="mt-2 max-h-24 space-y-0.5 overflow-y-auto text-xs text-muted-foreground">
                      {(item.mensagens as Array<Record<string, unknown>>).slice(-5).map((m, j) => (
                        <li key={j}>
                          {String(m.direcao || "")}: {String(m.texto || "").slice(0, 120)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
                {aba === "retornos" && Number.isFinite(id) && id > 0 && statusOpcoes.length > 0 ? (
                  <form action={acaoSt} className="flex flex-wrap items-center gap-2">
                    <input type="hidden" name="slug" value={slug} />
                    <input type="hidden" name="id" value={id} />
                    <select
                      name="status_codigo"
                      defaultValue={statusAtual}
                      className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm"
                      disabled={pendSt}
                    >
                      {statusOpcoes.map((s) => (
                        <option key={s.codigo} value={s.codigo}>
                          {s.nome}
                        </option>
                      ))}
                    </select>
                    <Button type="submit" tamanho="pequeno" disabled={pendSt}>
                      Salvar
                    </Button>
                  </form>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
