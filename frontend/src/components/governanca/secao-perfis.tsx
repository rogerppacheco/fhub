"use client";

import { useActionState, useMemo, useState } from "react";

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
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { excluirGrupo, salvarGrupo, type EstadoGovernanca } from "@/lib/acoes-governanca";
import { semAcentos } from "@/lib/cadastros-modelos";

const INICIAL: EstadoGovernanca = {};
const FORM_PERFIL = "form-perfil-acesso";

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
  const [aberto, setAberto] = useState(false);
  const [filtro, setFiltro] = useState("");
  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(
    async (a: EstadoGovernanca, f: FormData) => {
      const r = await salvarGrupo(a, f);
      if (r.ok) {
        setEditando(null);
        setAberto(false);
      }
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
    <div className="flex flex-col gap-2">
      <div className="flex h-control-compact items-center gap-2">
        <h2 className="text-sm font-semibold">Perfis de Acesso (Grupos)</h2>
        <Button
          tamanho="pequeno"
          className="ml-auto"
          onClick={() => {
            setEditando(null);
            setFiltro("");
            setAberto(true);
          }}
        >
          Novo perfil
        </Button>
      </div>
      <MensagemEstado
        erro={estSalvar.erro || estExcluir.erro}
        ok={estSalvar.ok || estExcluir.ok}
        detalhe={estSalvar.detalhe || estExcluir.detalhe}
      />

      <AreaTabela className="max-h-[28rem] flex-none">
        <TabelaOperacional>
          <CabecalhoTabela>
            <tr>
              <Th>Perfil</Th>
              <Th>Permissões</Th>
              <Th>
                <span className="sr-only">Ações</span>
              </Th>
            </tr>
          </CabecalhoTabela>
          <tbody>
            {grupos.map((g) => (
              <LinhaTabela key={g.id}>
                <Td className="font-medium">{g.name}</Td>
                <Td className="tabular-nums">
                  {g.permissions_details?.length ?? g.permissions?.length ?? 0}
                </Td>
                <Td>
                  <div className="flex justify-end gap-1">
                    <Button
                      tamanho="pequeno"
                      variante="contorno"
                      onClick={() => {
                        setEditando(g);
                        setFiltro("");
                        setAberto(true);
                      }}
                    >
                      Editar
                    </Button>
                    <BotaoExcluir
                      slug={slug}
                      id={g.id}
                      action={acaoExcluir}
                      pendente={pendExcluir}
                      titulo="Excluir perfil"
                      aviso="O grupo de acesso será removido."
                    />
                  </div>
                </Td>
              </LinhaTabela>
            ))}
          </tbody>
        </TabelaOperacional>
      </AreaTabela>

      <Drawer
        aberto={aberto}
        onAbertoChange={setAberto}
        titulo={editando ? `Editar: ${editando.name}` : "Novo perfil"}
        tamanho="lg"
        rotuloAcao="Salvar"
        formId={FORM_PERFIL}
        loading={pendSalvar}
      >
        <form
          key={editando?.id ?? "novo"}
          id={FORM_PERFIL}
          action={acaoSalvar}
          className="flex flex-col gap-3"
        >
          <input type="hidden" name="slug" value={slug} />
          {editando ? <input type="hidden" name="id" value={editando.id} /> : null}
          <Input name="name" placeholder="Nome do perfil" required defaultValue={editando?.name ?? ""} />
          <Input
            type="search"
            value={filtro}
            onChange={(e) => setFiltro(e.target.value)}
            placeholder="Filtrar permissões"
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
        </form>
      </Drawer>
    </div>
  );
}
