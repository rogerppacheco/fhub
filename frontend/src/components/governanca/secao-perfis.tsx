"use client";

import { Plus, Search } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useActionState, useCallback, useMemo, useState } from "react";
import { toast } from "sonner";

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
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [editando, setEditando] = useState<Grupo | null>(null);
  const [aberto, setAberto] = useState(false);
  const [buscaPerfis, setBuscaPerfis] = useState(() => searchParams.get("q") ?? "");
  const [filtro, setFiltro] = useState("");

  const atualizarBusca = useCallback(
    (valor: string) => {
      setBuscaPerfis(valor);
      if (typeof window === "undefined") return;
      const sp = new URLSearchParams(window.location.search);
      if (valor.trim()) sp.set("q", valor.trim());
      else sp.delete("q");
      const qs = sp.toString();
      window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname],
  );

  const [estSalvar, acaoSalvar, pendSalvar] = useActionState(
    async (a: EstadoGovernanca, f: FormData) => {
      const r = await salvarGrupo(a, f);
      if (r.ok) {
        toast.success(r.detalhe || "Perfil salvo com sucesso.");
        setEditando(null);
        setAberto(false);
      } else if (r.erro) {
        toast.error(r.erro);
      }
      return r;
    },
    INICIAL,
  );
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(
    async (a: EstadoGovernanca, f: FormData) => {
      const r = await excluirGrupo(a, f);
      if (r.ok) toast.success(r.detalhe || "Perfil excluído.");
      else if (r.erro) toast.error(r.erro);
      return r;
    },
    INICIAL,
  );

  const selecionadas = useMemo(() => {
    if (!editando) return new Set<number>();
    if (editando.permissions?.length) return new Set(editando.permissions);
    return new Set((editando.permissions_details ?? []).map((p) => p.id));
  }, [editando]);

  const termoPerfis = semAcentos(buscaPerfis.trim());
  const gruposVisiveis = useMemo(
    () => grupos.filter((g) => !termoPerfis || semAcentos(g.name).includes(termoPerfis)),
    [grupos, termoPerfis],
  );

  const termo = semAcentos(filtro.trim());
  const permissoesVisiveis = permissoes.filter(
    (p) => !termo || semAcentos(`${p.name} ${p.codename}`).includes(termo),
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={buscaPerfis}
            onChange={(e) => atualizarBusca(e.target.value)}
            placeholder="Buscar perfil…"
            aria-label="Buscar perfil"
            className="h-control-compact pl-8"
          />
        </div>
        <span className="text-xs text-muted-foreground tabular-nums">
          {gruposVisiveis.length} de {grupos.length}
        </span>
        <Button
          tamanho="pequeno"
          className="ml-auto"
          onClick={() => {
            setEditando(null);
            setFiltro("");
            setAberto(true);
          }}
        >
          <Plus aria-hidden="true" />
          Novo perfil
        </Button>
      </div>
      {estSalvar.erro || estExcluir.erro ? (
        <MensagemEstado
          erro={estSalvar.erro || estExcluir.erro}
          ok={estSalvar.ok || estExcluir.ok}
          detalhe={estSalvar.detalhe || estExcluir.detalhe}
        />
      ) : null}

      <AreaTabela>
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
            {gruposVisiveis.map((g) => (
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
