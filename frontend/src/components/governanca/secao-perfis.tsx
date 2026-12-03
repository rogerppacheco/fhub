"use client";

import { useActionState, useMemo, useState } from "react";

import { MensagemEstado } from "@/components/governanca/mensagem-estado";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { excluirGrupo, salvarGrupo, type EstadoGovernanca } from "@/lib/acoes-governanca";
import { semAcentos } from "@/lib/cadastros-modelos";

const INICIAL: EstadoGovernanca = {};

type Grupo = {
  id: number;
  name: string;
  permissions?: number[];
  permissions_details?: Array<{ id: number; name: string; codename: string }>;
};

type Permissao = { id: number; name: string; codename: string };

type Props = {
  slug: string;
  grupos: Grupo[];
  permissoes: Permissao[];
};

export function SecaoPerfis({ slug, grupos, permissoes }: Props) {
  const [editando, setEditando] = useState<Grupo | null>(null);
  const [filtro, setFiltro] = useState("");
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(
    async (a: EstadoGovernanca, f: FormData) => {
      const r = await salvarGrupo(a, f);
      if (r.ok) setEditando(null);
      return r;
    },
    INICIAL,
  );
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(excluirGrupo, INICIAL);

  const selecionadas = useMemo(() => {
    if (!editando) return new Set<number>();
    if (editando.permissions?.length) return new Set(editando.permissions);
    return new Set((editando.permissions_details ?? []).map((p) => p.id));
  }, [editando]);

  const termo = semAcentos(filtro.trim());
  const permissoesVisiveis = permissoes.filter(
    (p) => !termo || semAcentos(`${p.name} ${p.codename}`).includes(termo),
  );

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Perfis de Acesso (Grupos)</h2>
      <MensagemEstado
        erro={estSalvar.erro || estExcluir.erro}
        ok={estSalvar.ok || estExcluir.ok}
        detalhe={estSalvar.detalhe || estExcluir.detalhe}
      />

      <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-card">
        {grupos.map((g) => (
          <li key={g.id} className="flex items-center justify-between gap-2 px-4 py-3 text-sm">
            <div>
              <p className="font-medium">{g.name}</p>
              <p className="text-xs text-muted-foreground">
                {(g.permissions_details?.length ?? g.permissions?.length ?? 0)} permissões
              </p>
            </div>
            <div className="flex gap-2">
              <Button tamanho="pequeno" variante="contorno" onClick={() => setEditando(g)}>
                Editar
              </Button>
              <form action={acaoExcluir}>
                <input type="hidden" name="slug" value={slug} />
                <input type="hidden" name="id" value={g.id} />
                <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendExcluir}>
                  Excluir
                </Button>
              </form>
            </div>
          </li>
        ))}
      </ul>

      <form
        key={editando?.id ?? "novo"}
        action={acaoSalvar}
        className="flex flex-col gap-3 rounded-2xl border border-border bg-card p-4"
      >
        <h3 className="text-sm font-semibold">
          {editando ? `Editar: ${editando.name}` : "Novo perfil"}
        </h3>
        <input type="hidden" name="slug" value={slug} />
        {editando ? <input type="hidden" name="id" value={editando.id} /> : null}
        <Input name="name" placeholder="Nome do perfil" required defaultValue={editando?.name ?? ""} />
        <Input
          type="search"
          value={filtro}
          onChange={(e) => setFiltro(e.target.value)}
          placeholder="Filtrar permissões"
          className="h-10"
        />
        <div className="max-h-72 overflow-y-auto rounded-lg border border-border p-3">
          {permissoesVisiveis.map((p) => (
            <label key={p.id} className="flex items-start gap-2 border-b border-border py-1.5 text-sm last:border-0">
              <input
                type="checkbox"
                name="permissions"
                value={p.id}
                defaultChecked={selecionadas.has(p.id)}
                className="mt-0.5 size-4 accent-primary"
              />
              <span>
                <span className="font-medium">{p.name}</span>
                <span className="block text-xs text-muted-foreground">{p.codename}</span>
              </span>
            </label>
          ))}
        </div>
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
