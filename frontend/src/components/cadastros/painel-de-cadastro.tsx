"use client";

import { LoaderCircle, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { useActionState, useState, useTransition, type ReactNode } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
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
};

/** Montado a cada abertura do diálogo, para começar sem erros da vez anterior. */
function Formulario<T extends Registro>({
  slug,
  item,
  acaoSalvar,
  campos,
  aoConcluir,
}: FormularioProps<T>) {
  const [estado, acao, enviando] = useActionState(
    async (anterior: EstadoDoCadastro, formulario: FormData) => {
      const resultado = await acaoSalvar(anterior, formulario);
      if (resultado.ok) aoConcluir();
      return resultado;
    },
    CADASTRO_INICIAL,
  );

  return (
    <form action={acao} noValidate className="mt-5 flex flex-col gap-5">
      <input type="hidden" name="slug" value={slug} />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}

      {estado.erro ? <Alerta>{estado.erro}</Alerta> : null}

      {campos({ item, estado })}

      <div className="mt-1 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <DialogClose asChild>
          <Button type="button" variante="contorno" disabled={enviando}>
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" disabled={enviando}>
          {enviando ? (
            <>
              <LoaderCircle className="animate-spin" aria-hidden="true" />
              Salvando…
            </>
          ) : (
            "Salvar"
          )}
        </Button>
      </div>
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
  const [busca, setBusca] = useState("");
  const [mostrarInativos, setMostrarInativos] = useState(false);
  // `undefined` = diálogo fechado; `null` = criando; registro = editando.
  const [emEdicao, setEmEdicao] = useState<T | null | undefined>(undefined);
  const [aExcluir, setAExcluir] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [idEmAndamento, setIdEmAndamento] = useState<number | null>(null);
  const [, iniciarAcao] = useTransition();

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
    iniciarAcao(async () => {
      const resultado = await definirAtivo(slug, recursoComAtivo, item.id, item.ativo === false);
      if (resultado.erro) setErro(resultado.erro);
      setIdEmAndamento(null);
    });
  }

  function excluir(item: T) {
    if (!exclusao) return;
    setErro(null);
    setIdEmAndamento(item.id);
    iniciarAcao(async () => {
      const resultado = await exclusao.acao(slug, item.id);
      if (resultado.erro) setErro(resultado.erro);
      setIdEmAndamento(null);
      setAExcluir(null);
    });
  }

  const botaoNovo = podeCriar ? (
    <Button onClick={() => setEmEdicao(null)}>
      <Plus aria-hidden="true" />
      {rotulos.novo}
    </Button>
  ) : null;

  return (
    <div className="flex flex-col gap-5">
      {podeAlterar && impedimentoParaCriar ? (
        <div className="rounded-xl border border-border bg-muted/60 px-4 py-3 text-sm leading-6 text-muted-foreground">
          {impedimentoParaCriar}
        </div>
      ) : null}

      {itens.length > 0 ? (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder={rotulos.busca}
              aria-label={rotulos.busca}
              className="h-10 pl-10"
            />
          </div>
          {inativos > 0 ? (
            <label className="flex items-center gap-2 text-sm text-muted-foreground select-none">
              <input
                type="checkbox"
                checked={mostrarInativos}
                onChange={(evento) => setMostrarInativos(evento.target.checked)}
                className="size-4 accent-primary"
              />
              Mostrar inativos ({inativos})
            </label>
          ) : null}
          <div className="sm:ml-auto">{botaoNovo}</div>
        </div>
      ) : null}

      {erro ? <Alerta>{erro}</Alerta> : null}

      {itens.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border px-6 py-12 text-center">
          <p className="max-w-md text-sm leading-6 text-muted-foreground">{vazio}</p>
          {botaoNovo}
        </div>
      ) : visiveis.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          {termo
            ? `Nenhum resultado para “${busca.trim()}”.`
            : "Todos os registros estão inativos. Marque “Mostrar inativos” para vê-los."}
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
                  {colunas.map((coluna) => (
                    <th
                      key={coluna.titulo}
                      scope="col"
                      className={cn("px-5 py-3 font-medium whitespace-nowrap", coluna.className)}
                    >
                      {coluna.titulo}
                    </th>
                  ))}
                  {recursoComAtivo ? (
                    <th scope="col" className="px-5 py-3 font-medium">
                      Situação
                    </th>
                  ) : null}
                  {podeAlterar ? (
                    <th scope="col" className="px-5 py-3">
                      <span className="sr-only">Ações</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {visiveis.map((item) => {
                  const inativo = item.ativo === false;
                  const ocupado = idEmAndamento === item.id;
                  return (
                    <tr
                      key={item.id}
                      aria-busy={ocupado || undefined}
                      className={cn(
                        "border-b border-border transition-opacity last:border-0",
                        inativo && "text-muted-foreground",
                        ocupado && "opacity-60",
                      )}
                    >
                      {colunas.map((coluna) => (
                        <td key={coluna.titulo} className={cn("px-5 py-3.5", coluna.className)}>
                          {coluna.celula(item)}
                        </td>
                      ))}
                      {recursoComAtivo ? (
                        <td className="px-5 py-3.5">
                          <Badge tom={inativo ? "neutro" : "positivo"}>
                            {inativo ? "Inativo" : "Ativo"}
                          </Badge>
                        </td>
                      ) : null}
                      {podeAlterar ? (
                        <td className="px-3 py-2">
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
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Dialog
        open={emEdicao !== undefined}
        onOpenChange={(aberto) => {
          if (!aberto) setEmEdicao(undefined);
        }}
      >
        <DialogContent>
          <DialogTitle>{emEdicao ? rotulos.editar : rotulos.novo}</DialogTitle>
          <DialogDescription className="sr-only">
            Preencha os campos e salve para atualizar o cadastro.
          </DialogDescription>
          {emEdicao !== undefined ? (
            <Formulario
              key={emEdicao?.id ?? "novo"}
              slug={slug}
              item={emEdicao}
              acaoSalvar={acaoSalvar}
              campos={campos}
              aoConcluir={() => setEmEdicao(undefined)}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      {exclusao ? (
        <AlertDialog
          open={aExcluir !== null}
          onOpenChange={(aberto) => {
            if (!aberto && idEmAndamento === null) setAExcluir(null);
          }}
        >
          <AlertDialogContent>
            <AlertDialogTitle>Excluir “{aExcluir ? identificacao(aExcluir) : ""}”?</AlertDialogTitle>
            <AlertDialogDescription>{exclusao.aviso}</AlertDialogDescription>
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <AlertDialogCancel asChild>
                <Button variante="contorno" disabled={idEmAndamento !== null}>
                  Cancelar
                </Button>
              </AlertDialogCancel>
              <Button
                variante="perigo"
                disabled={idEmAndamento !== null}
                onClick={() => aExcluir && excluir(aExcluir)}
              >
                {idEmAndamento !== null ? (
                  <>
                    <LoaderCircle className="animate-spin" aria-hidden="true" />
                    Excluindo…
                  </>
                ) : (
                  "Excluir"
                )}
              </Button>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  );
}
