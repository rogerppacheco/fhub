"use client";

import { LoaderCircle, Pencil, Plus, Search } from "lucide-react";
import { useActionState, useState } from "react";

import { Alerta } from "@/components/ui/alerta";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Campo, atributosDoCampo } from "@/components/ui/campo";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { salvarUsuario } from "@/lib/acoes-usuarios";
import { semAcentos } from "@/lib/cadastros-modelos";
import {
  USUARIO_INICIAL,
  type EstadoDoUsuario,
  type UsuarioDaEmpresa,
} from "@/lib/usuarios-modelos";

type Props = { slug: string; itens: UsuarioDaEmpresa[]; podeAlterar: boolean };

function Formulario({
  slug,
  item,
  aoConcluir,
}: {
  slug: string;
  item: UsuarioDaEmpresa | null;
  aoConcluir: () => void;
}) {
  const [estado, acao, enviando] = useActionState(
    async (anterior: EstadoDoUsuario, formulario: FormData) => {
      const resultado = await salvarUsuario(anterior, formulario);
      if (resultado.ok) aoConcluir();
      return resultado;
    },
    USUARIO_INICIAL,
  );

  const valor = (campo: string, fallback = "") => estado.valores?.[campo] ?? fallback;

  return (
    <form action={acao} noValidate className="mt-5 flex flex-col gap-5">
      <input type="hidden" name="slug" value={slug} />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      {estado.erro ? <Alerta>{estado.erro}</Alerta> : null}

      <Campo id="usuario-username" rotulo="Usuário" erro={estado.erros?.username}>
        <Input
          {...atributosDoCampo("usuario-username", { erro: estado.erros?.username })}
          name="username"
          defaultValue={valor("username", item?.username ?? "")}
          autoComplete="off"
          required
          autoFocus
        />
      </Campo>
      <div className="grid gap-5 sm:grid-cols-2">
        <Campo id="usuario-nome" rotulo="Nome" opcional erro={estado.erros?.first_name}>
          <Input
            {...atributosDoCampo("usuario-nome", { erro: estado.erros?.first_name })}
            name="first_name"
            defaultValue={valor("first_name", item?.first_name ?? "")}
            autoComplete="given-name"
          />
        </Campo>
        <Campo id="usuario-sobrenome" rotulo="Sobrenome" opcional erro={estado.erros?.last_name}>
          <Input
            {...atributosDoCampo("usuario-sobrenome", { erro: estado.erros?.last_name })}
            name="last_name"
            defaultValue={valor("last_name", item?.last_name ?? "")}
            autoComplete="family-name"
          />
        </Campo>
      </div>
      <Campo id="usuario-email" rotulo="E-mail" opcional erro={estado.erros?.email}>
        <Input
          {...atributosDoCampo("usuario-email", { erro: estado.erros?.email })}
          type="email"
          name="email"
          defaultValue={valor("email", item?.email ?? "")}
          autoComplete="email"
        />
      </Campo>
      <Campo
        id="usuario-senha"
        rotulo={item ? "Nova senha" : "Senha inicial"}
        opcional={Boolean(item)}
        erro={estado.erros?.password}
        dica={item ? "Deixe em branco para manter a senha atual." : undefined}
      >
        <Input
          {...atributosDoCampo("usuario-senha", {
            erro: estado.erros?.password,
            dica: item ? "Deixe em branco para manter a senha atual." : undefined,
          })}
          type="password"
          name="password"
          defaultValue={valor("password")}
          autoComplete="new-password"
          required={!item}
        />
      </Campo>
      <label className="flex items-center gap-2 text-sm select-none">
        <input
          type="checkbox"
          name="is_active"
          value="1"
          defaultChecked={
            estado.valores ? estado.valores.is_active === "1" : item ? item.is_active : true
          }
          className="size-4 accent-primary"
        />
        Usuário ativo
      </label>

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

export function PainelDeUsuarios({ slug, itens, podeAlterar }: Props) {
  const [busca, setBusca] = useState("");
  const [mostrarInativos, setMostrarInativos] = useState(false);
  const [emEdicao, setEmEdicao] = useState<UsuarioDaEmpresa | null | undefined>(undefined);

  const inativos = itens.filter((item) => !item.is_active).length;
  const termo = semAcentos(busca.trim());
  const visiveis = itens.filter(
    (item) =>
      (mostrarInativos || item.is_active) &&
      (termo === "" ||
        semAcentos(
          `${item.username} ${item.nome_completo ?? ""} ${item.first_name} ${item.last_name} ${item.email ?? ""} ${item.perfil_nome ?? ""}`,
        ).includes(termo)),
  );

  const botaoNovo = podeAlterar ? (
    <Button onClick={() => setEmEdicao(null)}>
      <Plus aria-hidden="true" />
      Novo usuário
    </Button>
  ) : null;

  return (
    <div className="flex flex-col gap-5">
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
              placeholder="Buscar usuário"
              aria-label="Buscar usuário"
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

      {itens.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-border px-6 py-12 text-center">
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            Nenhum usuário listado nesta empresa.
          </p>
          {botaoNovo}
        </div>
      ) : visiveis.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          {termo
            ? `Nenhum resultado para “${busca.trim()}”.`
            : "Todos os usuários estão inativos. Marque “Mostrar inativos” para vê-los."}
        </p>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-border bg-card shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs tracking-wide text-muted-foreground uppercase">
                  <th scope="col" className="px-5 py-3 font-medium">
                    Usuário
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Perfil
                  </th>
                  <th scope="col" className="px-5 py-3 font-medium">
                    Situação
                  </th>
                  {podeAlterar ? (
                    <th scope="col" className="px-5 py-3">
                      <span className="sr-only">Ações</span>
                    </th>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {visiveis.map((usuario) => {
                  const nome =
                    usuario.nome_completo?.trim() ||
                    `${usuario.first_name} ${usuario.last_name}`.trim() ||
                    usuario.username;
                  return (
                    <tr
                      key={usuario.id}
                      className={`border-b border-border last:border-0 ${usuario.is_active ? "" : "text-muted-foreground"}`}
                    >
                      <td className="px-5 py-3.5">
                        <span className="font-medium">{nome}</span>
                        <p className="mt-0.5 text-xs text-muted-foreground">{usuario.username}</p>
                      </td>
                      <td className="px-5 py-3.5">{usuario.perfil_nome ?? "—"}</td>
                      <td className="px-5 py-3.5">
                        <Badge tom={usuario.is_active ? "positivo" : "neutro"}>
                          {usuario.is_active ? "Ativo" : "Inativo"}
                        </Badge>
                      </td>
                      {podeAlterar ? (
                        <td className="px-3 py-2">
                          <div className="flex justify-end">
                            <Button
                              variante="discreto"
                              tamanho="icone"
                              onClick={() => setEmEdicao(usuario)}
                              aria-label={`Editar ${nome}`}
                              title="Editar"
                            >
                              <Pencil aria-hidden="true" />
                            </Button>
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
          <DialogTitle>{emEdicao ? "Editar usuário" : "Novo usuário"}</DialogTitle>
          <DialogDescription className="sr-only">
            Preencha os campos e salve para atualizar o usuário.
          </DialogDescription>
          {emEdicao !== undefined ? (
            <Formulario
              key={emEdicao?.id ?? "novo"}
              slug={slug}
              item={emEdicao}
              aoConcluir={() => setEmEdicao(undefined)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
