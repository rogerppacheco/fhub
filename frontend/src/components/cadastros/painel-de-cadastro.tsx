"use client";

import { Pencil, Plus, Search, Trash2 } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useActionState, useCallback, useEffect, useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";

import {
  AreaTabela,
  BadgeStatus,
  CabecalhoTabela,
  LinhaTabela,
  TabelaOperacional,
  Td,
  Th,
} from "@/components/auditoria/tabela-operacional";
import { Alerta } from "@/components/ui/alerta";
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { definirAtivo } from "@/lib/acoes-cadastros";
import { CADASTRO_INICIAL, semAcentos, type EstadoDoCadastro } from "@/lib/cadastros-modelos";
import { cn } from "@/lib/utils";

type Registro = { id: number; nome: string; ativo?: boolean };

export type Coluna<T> = {
  titulo: string;
  celula: (item: T) => ReactNode;
  /** Classes da célula e do cabeçalho (alinhamento, largura). */
  className?: string;
};

type PainelDeCadastroProps<T extends Registro> = {
  slug: string;
  itens: T[];
  colunas: Coluna<T>[];
  /** Mostra os controles de edição. A autorização de verdade é da API. */
  podeAlterar: boolean;
  rotulos: { novo: string; editar: string; busca: string };
  /** Texto do estado vazio, quando ainda não há nenhum registro. */
  vazio: string;
  /**
   * Como o registro é chamado nos botões e na confirmação de exclusão. Padrão: o
   * nome. Informe quando o nome sozinho se repete (status de tipos diferentes).
   */
  identificacao?: (item: T) => string;
  /** Onde a busca procura (nome e o que mais identificar o registro). */
  textoDeBusca: (item: T) => string;
  acaoSalvar: (anterior: EstadoDoCadastro, formulario: FormData) => Promise<EstadoDoCadastro>;
  /** Campos do formulário; `item` é `null` ao criar. */
  campos: (contexto: { item: T | null; estado: EstadoDoCadastro }) => ReactNode;
  /** Rota da API em que o registro é ativado e inativado (cadastros com `ativo`). */
  recursoComAtivo?: string;
  /** Exclusão definitiva, para os cadastros que não têm `ativo`. */
  exclusao?: {
    acao: (slug: string, id: number) => Promise<{ erro?: string }>;
    aviso: string;
  };
  /** Motivo pelo qual ainda não dá para criar (ex.: plano sem operadora cadastrada). */
  impedimentoParaCriar?: ReactNode;
};

type FormularioProps<T extends Registro> = Pick<
  PainelDeCadastroProps<T>,
  "slug" | "acaoSalvar" | "campos"
> & {
  item: T | null;
  aoConcluir: () => void;
  aoPendente: (pendente: boolean) => void;
};

const FORM_CADASTRO = "form-cadastro";

/** Montado a cada abertura do painel, para começar sem erros da vez anterior. */
function Formulario<T extends Registro>({
  slug,
  item,
  acaoSalvar,
  campos,
  aoConcluir,
  aoPendente,
}: FormularioProps<T>) {
  const [estado, acao, enviando] = useActionState(
    async (anterior: EstadoDoCadastro, formulario: FormData) => {
      const resultado = await acaoSalvar(anterior, formulario);
      if (resultado.ok) aoConcluir();
      return resultado;
    },
    CADASTRO_INICIAL,
  );

  useEffect(() => {
    aoPendente(enviando);
  }, [enviando, aoPendente]);

  return (
    <form id={FORM_CADASTRO} action={acao} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="slug" value={slug} />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}

      {estado.erro ? <Alerta>{estado.erro}</Alerta> : null}

      {campos({ item, estado })}
    </form>
  );
}

/**
 * Lista de um cadastro da empresa, com busca e — para quem administra — criação,
 * edição e ativação/inativação ou exclusão. Cada cadastro informa as colunas e
 * os campos do formulário; o resto é igual para todos.
 */
export function PainelDeCadastro<T extends Registro>({
  slug,
  itens,
  colunas,
  podeAlterar,
  rotulos,
  vazio,
  identificacao = (item) => item.nome,
  textoDeBusca,
  acaoSalvar,
  campos,
  recursoComAtivo,
  exclusao,
  impedimentoParaCriar,
}: PainelDeCadastroProps<T>) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [busca, setBusca] = useState(() => searchParams.get("q") ?? "");
  const [mostrarInativos, setMostrarInativos] = useState(() => searchParams.get("inativos") === "1");
  // `undefined` = painel fechado; `null` = criando; registro = editando.
  const [emEdicao, setEmEdicao] = useState<T | null | undefined>(undefined);
  const [aExcluir, setAExcluir] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [idEmAndamento, setIdEmAndamento] = useState<number | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [, iniciarAcao] = useTransition();

  const sincronizarUrl = useCallback(
    (patch: { q?: string; inativos?: boolean }) => {
      if (patch.q !== undefined) setBusca(patch.q);
      if (patch.inativos !== undefined) setMostrarInativos(patch.inativos);
      if (typeof window === "undefined") return;
      const sp = new URLSearchParams(window.location.search);
      if (patch.q !== undefined) {
        if (patch.q.trim()) sp.set("q", patch.q.trim());
        else sp.delete("q");
      }
      if (patch.inativos !== undefined) {
        if (patch.inativos) sp.set("inativos", "1");
        else sp.delete("inativos");
      }
      const qs = sp.toString();
      window.history.replaceState(null, "", qs ? `${pathname}?${qs}` : pathname);
    },
    [pathname],
  );

  const inativos = recursoComAtivo ? itens.filter((item) => item.ativo === false).length : 0;
  const termo = semAcentos(busca.trim());
  const visiveis = itens.filter(
    (item) =>
      (mostrarInativos || item.ativo !== false) &&
      (termo === "" || semAcentos(textoDeBusca(item)).includes(termo)),
  );
  const podeCriar = podeAlterar && !impedimentoParaCriar;

  function alternarAtivo(item: T) {
    if (!recursoComAtivo) return;
    setErro(null);
    setIdEmAndamento(item.id);
    const proximo = item.ativo === false;
    iniciarAcao(async () => {
      const resultado = await definirAtivo(slug, recursoComAtivo, item.id, proximo);
      if (resultado.erro) {
        setErro(resultado.erro);
        toast.error(resultado.erro);
      } else {
        toast.success(proximo ? "Registro reativado." : "Registro inativado.");
      }
      setIdEmAndamento(null);
    });
  }

  function excluir(item: T) {
    if (!exclusao) return;
    setErro(null);
    setIdEmAndamento(item.id);
    iniciarAcao(async () => {
      const resultado = await exclusao.acao(slug, item.id);
      if (resultado.erro) {
        setErro(resultado.erro);
        toast.error(resultado.erro);
      } else {
        toast.success("Registro excluído.");
      }
      setIdEmAndamento(null);
      setAExcluir(null);
    });
  }

  const botaoNovo = podeCriar ? (
    <Button tamanho="pequeno" onClick={() => setEmEdicao(null)}>
      <Plus aria-hidden="true" />
      {rotulos.novo}
    </Button>
  ) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {podeAlterar && impedimentoParaCriar ? (
        <div className="shrink-0 rounded-lg border border-border bg-muted/60 px-3 py-2 text-sm leading-6 text-muted-foreground">
          {impedimentoParaCriar}
        </div>
      ) : null}

      <div className="flex shrink-0 flex-wrap items-center gap-2">
        {itens.length > 0 ? (
          <>
            <div className="relative min-w-44 flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={busca}
                onChange={(evento) => sincronizarUrl({ q: evento.target.value })}
                placeholder={rotulos.busca}
                aria-label={rotulos.busca}
                className="h-control-compact pl-8"
              />
            </div>
            {inativos > 0 ? (
              <label className="flex items-center gap-1.5 text-xs text-muted-foreground select-none">
                <input
                  type="checkbox"
                  checked={mostrarInativos}
                  onChange={(evento) => sincronizarUrl({ inativos: evento.target.checked })}
                  className="size-3.5 accent-primary"
                />
                Inativos ({inativos})
              </label>
            ) : null}
            <span className="text-xs text-muted-foreground tabular-nums">
              {visiveis.length} de {itens.length}
            </span>
          </>
        ) : null}
        <div className="ml-auto flex items-center gap-1.5">{botaoNovo}</div>
      </div>

      {erro ? <Alerta>{erro}</Alerta> : null}

      {itens.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center">
          <p className="max-w-md text-sm leading-6 text-muted-foreground">{vazio}</p>
          {botaoNovo}
        </div>
      ) : visiveis.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          {termo
            ? `Nenhum resultado para “${busca.trim()}”.`
            : "Todos os registros estão inativos. Marque “Mostrar inativos” para vê-los."}
        </p>
      ) : (
        <AreaTabela>
          <TabelaOperacional>
            <CabecalhoTabela>
              <tr>
                {colunas.map((coluna) => (
                  <Th key={coluna.titulo} className={cn("whitespace-nowrap", coluna.className)}>
                    {coluna.titulo}
                  </Th>
                ))}
                {recursoComAtivo ? <Th>Situação</Th> : null}
                {podeAlterar ? (
                  <Th>
                    <span className="sr-only">Ações</span>
                  </Th>
                ) : null}
              </tr>
            </CabecalhoTabela>
            <tbody>
              {visiveis.map((item) => {
                const inativo = item.ativo === false;
                const ocupado = idEmAndamento === item.id;
                return (
                  <LinhaTabela
                    key={item.id}
                    aria-busy={ocupado || undefined}
                    className={cn(inativo && "text-muted-foreground", ocupado && "opacity-60")}
                  >
                    {colunas.map((coluna) => (
                      <Td key={coluna.titulo} className={coluna.className}>
                        {coluna.celula(item)}
                      </Td>
                    ))}
                    {recursoComAtivo ? (
                      <Td>
                        <BadgeStatus tom={inativo ? "neutro" : "positivo"}>
                          {inativo ? "Inativo" : "Ativo"}
                        </BadgeStatus>
                      </Td>
                    ) : null}
                    {podeAlterar ? (
                      <Td>
                        <div className="flex items-center justify-end gap-1">
                          {recursoComAtivo ? (
                            <Button
                              variante="discreto"
                              tamanho="pequeno"
                              disabled={idEmAndamento !== null}
                              onClick={() => alternarAtivo(item)}
                              aria-label={`${inativo ? "Reativar" : "Inativar"} ${identificacao(item)}`}
                            >
                              {inativo ? "Reativar" : "Inativar"}
                            </Button>
                          ) : null}
                          <Button
                            variante="discreto"
                            tamanho="icone"
                            disabled={idEmAndamento !== null}
                            onClick={() => setEmEdicao(item)}
                            aria-label={`Editar ${identificacao(item)}`}
                            title="Editar"
                          >
                            <Pencil aria-hidden="true" />
                          </Button>
                          {exclusao ? (
                            <Button
                              variante="discreto"
                              tamanho="icone"
                              disabled={idEmAndamento !== null}
                              onClick={() => setAExcluir(item)}
                              aria-label={`Excluir ${identificacao(item)}`}
                              title="Excluir"
                              className="hover:text-destructive"
                            >
                              <Trash2 aria-hidden="true" />
                            </Button>
                          ) : null}
                        </div>
                      </Td>
                    ) : null}
                  </LinhaTabela>
                );
              })}
            </tbody>
          </TabelaOperacional>
        </AreaTabela>
      )}

      <Drawer
        aberto={emEdicao !== undefined}
        onAbertoChange={(aberto) => {
          if (!aberto) {
            setEmEdicao(undefined);
            setSalvando(false);
          }
        }}
        titulo={emEdicao ? rotulos.editar : rotulos.novo}
        tamanho="md"
        rotuloAcao="Salvar"
        formId={FORM_CADASTRO}
        loading={salvando}
      >
        {emEdicao !== undefined ? (
          <Formulario
            key={emEdicao?.id ?? "novo"}
            slug={slug}
            item={emEdicao}
            acaoSalvar={acaoSalvar}
            campos={campos}
            aoConcluir={() => setEmEdicao(undefined)}
            aoPendente={setSalvando}
          />
        ) : null}
      </Drawer>

      {exclusao ? (
        <ModalPadrao
          aberto={aExcluir !== null}
          onAbertoChange={(aberto) => {
            if (!aberto && idEmAndamento === null) setAExcluir(null);
          }}
          titulo={`Excluir “${aExcluir ? identificacao(aExcluir) : ""}”?`}
          rotuloAcao="Excluir"
          varianteAcao="perigo"
          loading={idEmAndamento !== null}
          onAcao={() => aExcluir && excluir(aExcluir)}
        >
          <p className="text-sm leading-6 text-muted-foreground">{exclusao.aviso}</p>
        </ModalPadrao>
      ) : null}
    </div>
  );
}
