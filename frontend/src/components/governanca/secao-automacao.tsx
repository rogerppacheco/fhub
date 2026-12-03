"use client";

import { useActionState, useState } from "react";

import { MensagemEstado } from "@/components/governanca/mensagem-estado";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  excluirRegraAutomacao,
  salvarRegraAutomacao,
  type EstadoGovernanca,
} from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};

type Props = {
  slug: string;
  regras: Array<Record<string, unknown>>;
  grupos: Array<Record<string, unknown>>;
};

export function SecaoAutomacao({ slug, regras, grupos }: Props) {
  const [editando, setEditando] = useState<Record<string, unknown> | null>(null);
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(
    async (a: EstadoGovernanca, f: FormData) => {
      const r = await salvarRegraAutomacao(a, f);
      if (r.ok) setEditando(null);
      return r;
    },
    INICIAL,
  );
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirRegraAutomacao, INICIAL);

  const gruposIds = (editando?.destinos_grupos as unknown[] | undefined) ?? [];
  const numeros = (editando?.destinos_numeros as unknown[] | undefined) ?? [];

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Automação WhatsApp</h2>
      <MensagemEstado
        erro={estSalvar.erro || estExcluir.erro}
        ok={estSalvar.ok || estExcluir.ok}
        detalhe={estSalvar.detalhe || estExcluir.detalhe}
      />

      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {regras.map((r) => (
          <li key={String(r.id)} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
            <div>
              <p className="font-medium">{String(r.nome)}</p>
              <p className="text-muted-foreground">
                {String(r.evento_gatilho)} · {r.ativo === false ? "Inativa" : "Ativa"}
              </p>
            </div>
            <div className="flex gap-2">
              <Button tamanho="pequeno" variante="contorno" onClick={() => setEditando(r)}>
                Editar
              </Button>
              <form action={acaoExcluir}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="id" value={String(r.id)} />
                <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendExcluir}>
                  Excluir
                </Button>
              </form>
            </div>
          </li>
        ))}
        {regras.length === 0 ? (
          <li className="px-4 py-8 text-center text-sm text-muted-foreground">Nenhuma regra.</li>
        ) : null}
      </ul>

      {grupos.length > 0 ? (
        <div className="rounded-2xl border border-border bg-card p-3 text-xs text-muted-foreground">
          <p className="mb-1 font-medium text-foreground">Grupos disponíveis (copie o ID):</p>
          <ul className="flex flex-wrap gap-2">
            {grupos.map((g) => (
              <li key={String(g.id ?? g.jid ?? g.group_id)} className="rounded bg-muted px-2 py-1">
                {String(g.nome ?? g.name ?? g.subject ?? "Grupo")} ·{" "}
                {String(g.id ?? g.jid ?? g.group_id)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <form
        key={editando ? String(editando.id) : "nova"}
        action={acaoSalvar}
        className="grid gap-2 rounded-2xl border border-border bg-card p-4"
      >
        <h3 className="text-sm font-semibold">{editando ? "Editar regra" : "Nova regra"}</h3>
        <input type="hidden" name="slug" value={slug} />
        {editando ? <input type="hidden" name="id" value={String(editando.id)} /> : null}
        <Input name="nome" placeholder="Nome" required defaultValue={editando ? String(editando.nome ?? "") : ""} />
        <select
          name="evento_gatilho"
          defaultValue={String(editando?.evento_gatilho ?? "NOVO_CDOI")}
          className="h-11 rounded-lg border border-border bg-background px-2 text-sm"
        >
          <option value="NOVO_CDOI">Novo CDOI Solicitado</option>
        </select>
        <Input
          name="destinos_grupos"
          placeholder="IDs de grupos (separados por vírgula)"
          defaultValue={gruposIds.map(String).join(", ")}
        />
        <Input
          name="destinos_numeros"
          placeholder="Números individuais (separados por vírgula)"
          defaultValue={numeros.map(String).join(", ")}
        />
        <textarea
          name="template_mensagem"
          rows={4}
          defaultValue={
            editando
              ? String(editando.template_mensagem ?? "")
              : "🔔 *NOVO CDOI*\nCliente: {cliente}\nResp: {usuario}"
          }
          className="rounded-lg border border-border bg-background px-3 py-2 text-sm"
        />
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            name="ativo"
            value="1"
            defaultChecked={editando ? editando.ativo !== false : true}
          />
          Ativa
        </label>
        <div className="flex gap-2">
          <Button type="submit" disabled={pendSalvar}>
            {pendSalvar ? "Salvando…" : "Salvar"}
          </Button>
          {editando ? (
            <Button type="button" variante="contorno" onClick={() => setEditando(null)}>
              Cancelar
            </Button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
