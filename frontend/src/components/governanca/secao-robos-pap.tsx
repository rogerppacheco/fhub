"use client";

import { useActionState, useState } from "react";

import { MensagemEstado } from "@/components/governanca/mensagem-estado";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  excluirContaPap,
  salvarContaPap,
  type EstadoGovernanca,
} from "@/lib/acoes-governanca";

const INICIAL: EstadoGovernanca = {};

const FUNCOES = [
  { valor: "CONSULTA_ESTEIRA", rotulo: "Consulta PAP (Esteira)" },
  { valor: "WHATSAPP_BOT", rotulo: "Bot WhatsApp" },
  { valor: "HISTORICO_VENDAS", rotulo: "Histórico / Auditoria PAP" },
  { valor: "BRPRONTO_GED", rotulo: "Br Pronto / GED" },
  { valor: "IMPORT_OSAB_BI", rotulo: "Importação OSAB BI" },
  { valor: "OUTROS", rotulo: "Outros" },
];

type Props = { slug: string; itens: Array<Record<string, unknown>> };

export function SecaoRobosPap({ slug, itens }: Props) {
  const [editando, setEditando] = useState<Record<string, unknown> | null>(null);
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(
    async (a: EstadoGovernanca, f: FormData) => {
      const r = await salvarContaPap(a, f);
      if (r.ok) setEditando(null);
      return r;
    },
    INICIAL,
  );
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirContaPap, INICIAL);

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Contas de Serviço (Robôs PAP)</h2>
      <MensagemEstado
        erro={estSalvar.erro || estExcluir.erro}
        ok={estSalvar.ok || estExcluir.ok}
        detalhe={estSalvar.detalhe || estExcluir.detalhe}
      />

      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-8 text-center text-sm text-muted-foreground">
          Nenhuma conta PAP cadastrada.
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
          {itens.map((c) => (
            <li
              key={String(c.id)}
              className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm"
            >
              <div>
                <p className="font-medium">
                  {String(c.matricula)} · {String(c.funcao)}
                </p>
                <p className="text-muted-foreground">
                  {c.ativo === false ? "Inativa" : "Ativa"}
                  {c.em_uso ? " · em uso" : ""}
                  {c.dominio ? ` · ${String(c.dominio)}` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  tamanho="pequeno"
                  variante="contorno"
                  onClick={() => setEditando(c)}
                >
                  Editar
                </Button>
                <form action={acaoExcluir}>
                  <input type="hidden" name="slug" value={slug} />
                  <input type="hidden" name="id" value={String(c.id)} />
                  <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendExcluir}>
                    Excluir
                  </Button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}

      <form
        action={acaoSalvar}
        className="grid gap-2 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2"
        key={editando ? String(editando.id) : "nova"}
      >
        <h3 className="sm:col-span-2 text-sm font-semibold">
          {editando ? "Editar conta" : "Nova conta"}
        </h3>
        <input type="hidden" name="slug" value={slug} />
        {editando ? <input type="hidden" name="id" value={String(editando.id)} /> : null}
        <select
          name="funcao"
          defaultValue={String(editando?.funcao ?? "OUTROS")}
          className="h-11 rounded-lg border border-border bg-background px-2 text-sm"
        >
          {FUNCOES.map((f) => (
            <option key={f.valor} value={f.valor}>
              {f.rotulo}
            </option>
          ))}
        </select>
        <Input
          name="matricula"
          placeholder="Matrícula PAP"
          required
          defaultValue={editando ? String(editando.matricula ?? "") : ""}
        />
        <Input
          name="senha"
          type="password"
          placeholder={editando ? "Nova senha (opcional)" : "Senha"}
          required={!editando}
        />
        <Input
          name="dominio"
          placeholder="Domínio (Br Pronto)"
          defaultValue={editando ? String(editando.dominio ?? "") : ""}
        />
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            name="ativo"
            value="1"
            defaultChecked={editando ? editando.ativo !== false : true}
          />
          Ativa
        </label>
        <div className="sm:col-span-2 flex flex-wrap gap-2">
          <Button type="submit" disabled={pendSalvar}>
            {pendSalvar ? "Salvando…" : editando ? "Atualizar" : "Criar conta"}
          </Button>
          {editando ? (
            <Button type="button" variante="contorno" onClick={() => setEditando(null)}>
              Cancelar edição
            </Button>
          ) : null}
        </div>
      </form>
    </div>
  );
}
