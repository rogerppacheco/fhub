"use client";

import { LoaderCircle, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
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
import { excluirUsuario, reativarUsuario, salvarUsuario } from "@/lib/acoes-usuarios";
import { semAcentos } from "@/lib/cadastros-modelos";
import {
  USUARIO_INICIAL,
  type EstadoDoUsuario,
  type OpcaoSimples,
  type UsuarioDaEmpresa,
} from "@/lib/usuarios-modelos";
import { cn } from "@/lib/utils";

type Props = {
  slug: string;
  itens: UsuarioDaEmpresa[];
  podeAlterar: boolean;
  perfis?: OpcaoSimples[];
  supervisores?: OpcaoSimples[];
  grupos?: OpcaoSimples[];
  canais?: string[];
  clusters?: string[];
};

function idDe(valor: unknown): string {
  if (valor == null) return "";
  if (typeof valor === "number") return String(valor);
  if (typeof valor === "object" && "id" in (valor as object)) {
    return String((valor as { id: number }).id);
  }
  return String(valor);
}

function Check({
  name,
  rotulo,
  defaultChecked,
}: {
  name: string;
  rotulo: string;
  defaultChecked?: boolean;
}) {
  return (
    <label className="flex items-center gap-2 text-sm select-none">
      <input
        type="checkbox"
        name={name}
        value="1"
        defaultChecked={defaultChecked}
        className="size-4 accent-primary"
      />
      {rotulo}
    </label>
  );
}

function Formulario({
  slug,
  item,
  aoConcluir,
  perfis,
  supervisores,
  grupos,
  canais,
  clusters,
}: {
  slug: string;
  item: UsuarioDaEmpresa | null;
  aoConcluir: () => void;
  perfis: OpcaoSimples[];
  supervisores: OpcaoSimples[];
  grupos: OpcaoSimples[];
  canais: string[];
  clusters: string[];
}) {
  const [aba, setAba] = useState<"dados" | "financeiro" | "opcoes">("dados");
  const [estado, acao, enviando] = useActionState(
    async (anterior: EstadoDoUsuario, formulario: FormData) => {
      const resultado = await salvarUsuario(anterior, formulario);
      if (resultado.ok) aoConcluir();
      return resultado;
    },
    USUARIO_INICIAL,
  );

  const valor = (campo: string, fallback = "") => estado.valores?.[campo] ?? fallback;
  const bool = (campo: keyof UsuarioDaEmpresa, fallback = false) => {
    if (estado.valores) return estado.valores[campo] === "1";
    return Boolean(item?.[campo] ?? fallback);
  };
  const gruposSelecionados = new Set(
    estado.valores
      ? (estado.valores.groups || "").split(",").filter(Boolean)
      : (item?.groups_detalhe?.map((g) => String(g.id)) ??
          item?.groups?.map(String) ??
          []),
  );

  return (
    <form action={acao} noValidate className="mt-4 flex flex-col gap-4">
      <input type="hidden" name="slug" value={slug} />
      {item ? <input type="hidden" name="id" value={item.id} /> : null}
      {estado.erro ? <Alerta>{estado.erro}</Alerta> : null}

      <div className="flex gap-1 border-b border-border">
        {(
          [
            ["dados", "Dados"],
            ["financeiro", "Financeiro"],
            ["opcoes", "Opções"],
          ] as const
        ).map(([v, r]) => (
          <button
            key={v}
            type="button"
            onClick={() => setAba(v)}
            className={cn(
              "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
              aba === v
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground",
            )}
          >
            {r}
          </button>
        ))}
      </div>

      <div className={aba === "dados" ? "flex flex-col gap-4" : "hidden"}>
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
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="usuario-nome" rotulo="Nome" opcional erro={estado.erros?.first_name}>
            <Input
              name="first_name"
              defaultValue={valor("first_name", item?.first_name ?? "")}
            />
          </Campo>
          <Campo id="usuario-sobrenome" rotulo="Sobrenome" opcional>
            <Input
              name="last_name"
              defaultValue={valor("last_name", item?.last_name ?? "")}
            />
          </Campo>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="usuario-email" rotulo="E-mail" opcional>
            <Input
              type="email"
              name="email"
              defaultValue={valor("email", item?.email ?? "")}
            />
          </Campo>
          <Campo id="usuario-cpf" rotulo="CPF" opcional>
            <Input name="cpf" defaultValue={valor("cpf", item?.cpf ?? "")} />
          </Campo>
        </div>
        <Campo
          id="usuario-senha"
          rotulo={item ? "Nova senha" : "Senha inicial"}
          opcional={Boolean(item)}
          erro={estado.erros?.password}
          dica={item ? "Deixe em branco para manter." : undefined}
        >
          <Input
            type="password"
            name="password"
            defaultValue={valor("password")}
            autoComplete="new-password"
            required={!item}
          />
        </Campo>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="usuario-perfil" rotulo="Perfil CRM" opcional>
            <select
              name="perfil"
              defaultValue={valor("perfil", idDe(item?.perfil ?? item?.perfil_detalhe))}
              className="h-11 w-full rounded-lg border border-border bg-background px-2 text-sm"
            >
              <option value="">—</option>
              {perfis.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="usuario-supervisor" rotulo="Líder" opcional>
            <select
              name="supervisor"
              defaultValue={valor("supervisor", idDe(item?.supervisor))}
              className="h-11 w-full rounded-lg border border-border bg-background px-2 text-sm"
            >
              <option value="">—</option>
              {supervisores
                .filter((s) => s.id !== item?.id)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nome}
                  </option>
                ))}
            </select>
          </Campo>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="usuario-canal" rotulo="Canal" opcional>
            {canais.length > 0 ? (
              <select
                name="canal"
                defaultValue={valor("canal", item?.canal ?? "")}
                className="h-11 w-full rounded-lg border border-border bg-background px-2 text-sm"
              >
                <option value="">—</option>
                {canais.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            ) : (
              <Input name="canal" defaultValue={valor("canal", item?.canal ?? "")} />
            )}
          </Campo>
          <Campo id="usuario-cluster" rotulo="Cluster" opcional>
            {clusters.length > 0 ? (
              <select
                name="cluster"
                defaultValue={valor("cluster", item?.cluster ?? "")}
                className="h-11 w-full rounded-lg border border-border bg-background px-2 text-sm"
              >
                <option value="">—</option>
                {clusters.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            ) : (
              <Input name="cluster" defaultValue={valor("cluster", item?.cluster ?? "")} />
            )}
          </Campo>
        </div>
        {grupos.length > 0 ? (
          <fieldset className="rounded-xl border border-border p-3">
            <legend className="px-1 text-sm font-medium">Grupos de acesso</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {grupos.map((g) => (
                <label key={g.id} className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    name="groups"
                    value={g.id}
                    defaultChecked={gruposSelecionados.has(String(g.id))}
                    className="size-4 accent-primary"
                  />
                  {g.nome}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
        <div className="grid gap-4 sm:grid-cols-3">
          <Campo id="usuario-wpp" rotulo="WhatsApp" opcional>
            <Input name="tel_whatsapp" defaultValue={valor("tel_whatsapp", item?.tel_whatsapp ?? "")} />
          </Campo>
          <Campo id="usuario-mat-pap" rotulo="Matrícula PAP" opcional>
            <Input name="matricula_pap" defaultValue={valor("matricula_pap", item?.matricula_pap ?? "")} />
          </Campo>
          <Campo
            id="usuario-senha-pap"
            rotulo="Senha PAP"
            opcional
            dica={item?.senha_pap_preenchida ? "Já preenchida — deixe vazio para manter." : undefined}
          >
            <Input type="password" name="senha_pap" defaultValue={valor("senha_pap")} autoComplete="off" />
          </Campo>
        </div>
        <Check name="is_active" rotulo="Usuário ativo" defaultChecked={bool("is_active", true)} />
      </div>

      <div className={aba === "financeiro" ? "flex flex-col gap-4" : "hidden"}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Campo id="usuario-pix" rotulo="Chave PIX" opcional>
            <Input name="chave_pix" defaultValue={valor("chave_pix", item?.chave_pix ?? "")} />
          </Campo>
          <Campo id="usuario-conta" rotulo="Nome da conta" opcional>
            <Input name="nome_da_conta" defaultValue={valor("nome_da_conta", item?.nome_da_conta ?? "")} />
          </Campo>
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          {(
            [
              ["valor_almoco", "Almoço"],
              ["valor_passagem", "Passagem"],
              ["valor_ajuda_custo_mensal", "Ajuda de custo"],
              ["meta_comissao", "Meta comissão"],
              ["desconto_boleto", "Desc. boleto"],
              ["desconto_inclusao_viabilidade", "Desc. viabilidade"],
              ["desconto_instalacao_antecipada", "Desc. antecipação"],
              ["desconto_inss_fixo", "Desc. INSS"],
              ["adiantamento_cnpj", "Adiant. CNPJ"],
            ] as const
          ).map(([name, rotulo]) => (
            <Campo key={name} id={`usuario-${name}`} rotulo={rotulo} opcional>
              <Input
                name={name}
                defaultValue={valor(name, item?.[name] != null ? String(item[name]) : "")}
                inputMode="decimal"
              />
            </Campo>
          ))}
        </div>
        <Check
          name="recebe_adiantamento_cnpj"
          rotulo="Recebe adiantamento CNPJ"
          defaultChecked={bool("recebe_adiantamento_cnpj")}
        />
        <Check
          name="recebe_adiantamento_sabado"
          rotulo="Recebe adiantamento sábado"
          defaultChecked={bool("recebe_adiantamento_sabado")}
        />
      </div>

      <div className={aba === "opcoes" ? "grid gap-2 sm:grid-cols-2" : "hidden"}>
        {(
          [
            ["participa_controle_presenca", "Participa do controle de presença"],
            ["vendedor_solo", "Vendedor solo"],
            ["recebe_selfie_presenca", "Recebe selfie de presença"],
            ["autorizar_venda_sem_auditoria", "Autorizar venda sem auditoria"],
            ["autorizar_venda_automatica", "Autorizar venda automática"],
            ["autorizar_analise_credito_wpp", "Autorizar análise crédito WPP"],
            ["autorizar_inclusao_wpp", "Autorizar inclusão WPP"],
            ["autorizado_chamar_no_bot", "Autorizado a chamar no bot"],
            ["login_pap_disponivel_para_automacao", "Login PAP na automação"],
            ["pap_automacao_vender", "PAP automação vender"],
            ["pap_automacao_credito", "PAP automação crédito"],
            ["pap_automacao_pedido", "PAP automação pedido"],
            ["pap_automacao_status", "PAP automação status"],
            ["autorizar_historico_pap", "Autorizar histórico PAP"],
            ["pode_gestao_acessos", "Pode gestão de acessos"],
            ["pode_importar_nio_terceiros", "Pode importar NIO terceiros"],
            ["brpronto_disponivel_para_automacao", "Br Pronto na automação"],
            ["autorizar_consulta_bio_wpp", "Autorizar consulta bio WPP"],
            ["obriga_troca_senha", "Obrigar troca de senha"],
            ["is_staff", "Staff (equipe Fhub)"],
          ] as const
        ).map(([name, rotulo]) => (
          <Check key={name} name={name} rotulo={rotulo} defaultChecked={bool(name)} />
        ))}
        <div className="sm:col-span-2 grid gap-4 sm:grid-cols-3">
          <Campo id="usuario-br-login" rotulo="Br Pronto login" opcional>
            <Input name="brpronto_login" defaultValue={valor("brpronto_login", item?.brpronto_login ?? "")} />
          </Campo>
          <Campo id="usuario-br-dom" rotulo="Br Pronto domínio" opcional>
            <Input name="brpronto_dominio" defaultValue={valor("brpronto_dominio", item?.brpronto_dominio ?? "")} />
          </Campo>
          <Campo id="usuario-br-senha" rotulo="Br Pronto senha" opcional>
            <Input type="password" name="brpronto_senha" defaultValue={valor("brpronto_senha")} autoComplete="off" />
          </Campo>
        </div>
      </div>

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

export function PainelDeUsuarios({
  slug,
  itens,
  podeAlterar,
  perfis = [],
  supervisores = [],
  grupos = [],
  canais = [],
  clusters = [],
}: Props) {
  const [busca, setBusca] = useState("");
  const [filtroCanal, setFiltroCanal] = useState("");
  const [filtroCluster, setFiltroCluster] = useState("");
  const [mostrarInativos, setMostrarInativos] = useState(false);
  const [emEdicao, setEmEdicao] = useState<UsuarioDaEmpresa | null | undefined>(undefined);
  const [, acaoReativar, pendReativar] = useActionState(reativarUsuario, USUARIO_INICIAL);
  const [, acaoExcluir, pendExcluir] = useActionState(excluirUsuario, USUARIO_INICIAL);

  const canaisDisponiveis = canais.length
    ? canais
    : [...new Set(itens.map((i) => i.canal).filter(Boolean) as string[])].sort();
  const clustersDisponiveis = clusters.length
    ? clusters
    : [...new Set(itens.map((i) => i.cluster).filter(Boolean) as string[])].sort();

  const inativos = itens.filter((item) => !item.is_active).length;
  const termo = semAcentos(busca.trim());
  const visiveis = itens.filter((item) => {
    if (!mostrarInativos && !item.is_active) return false;
    if (filtroCanal && item.canal !== filtroCanal) return false;
    if (filtroCluster && item.cluster !== filtroCluster) return false;
    if (!termo) return true;
    return semAcentos(
      `${item.username} ${item.nome_completo ?? ""} ${item.first_name} ${item.last_name} ${item.email ?? ""} ${item.perfil_nome ?? ""} ${item.canal ?? ""} ${item.cluster ?? ""}`,
    ).includes(termo);
  });

  const botaoNovo = podeAlterar ? (
    <Button onClick={() => setEmEdicao(null)}>
      <Plus aria-hidden="true" />
      Novo usuário
    </Button>
  ) : null;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`/t/${slug}/governanca/usuarios-exportar`}
          className="text-sm text-primary underline-offset-2 hover:underline"
        >
          Exportar Excel
        </a>
      </div>

      {itens.length > 0 ? (
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative w-full sm:max-w-xs">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar usuário"
              aria-label="Buscar usuário"
              className="h-10 pl-10"
            />
          </div>
          {canaisDisponiveis.length > 0 ? (
            <select
              value={filtroCanal}
              onChange={(e) => setFiltroCanal(e.target.value)}
              className="h-10 rounded-lg border border-border bg-background px-2 text-sm"
              aria-label="Filtrar canal"
            >
              <option value="">Todos os canais</option>
              {canaisDisponiveis.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          ) : null}
          {clustersDisponiveis.length > 0 ? (
            <select
              value={filtroCluster}
              onChange={(e) => setFiltroCluster(e.target.value)}
              className="h-10 rounded-lg border border-border bg-background px-2 text-sm"
              aria-label="Filtrar cluster"
            >
              <option value="">Todos os clusters</option>
              {clustersDisponiveis.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          ) : null}
          {inativos > 0 ? (
            <label className="flex items-center gap-2 text-sm text-muted-foreground select-none">
              <input
                type="checkbox"
                checked={mostrarInativos}
                onChange={(e) => setMostrarInativos(e.target.checked)}
                className="size-4 accent-primary"
              />
              Mostrar inativos ({inativos})
            </label>
          ) : null}
          <div className="lg:ml-auto">{botaoNovo}</div>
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
          Nenhum resultado para os filtros aplicados.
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
                    Canal / Cluster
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
                  const perfilNome =
                    usuario.perfil_nome ||
                    (typeof usuario.perfil === "object" && usuario.perfil
                      ? usuario.perfil.nome
                      : null) ||
                    usuario.perfil_detalhe?.nome ||
                    "—";
                  return (
                    <tr
                      key={usuario.id}
                      className={`border-b border-border last:border-0 ${usuario.is_active ? "" : "text-muted-foreground"}`}
                    >
                      <td className="px-5 py-3.5">
                        <span className="font-medium">{nome}</span>
                        <p className="mt-0.5 text-xs text-muted-foreground">{usuario.username}</p>
                      </td>
                      <td className="px-5 py-3.5">{perfilNome}</td>
                      <td className="px-5 py-3.5 text-xs">
                        {[usuario.canal, usuario.cluster].filter(Boolean).join(" · ") || "—"}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge tom={usuario.is_active ? "positivo" : "neutro"}>
                          {usuario.is_active ? "Ativo" : "Inativo"}
                        </Badge>
                      </td>
                      {podeAlterar ? (
                        <td className="px-3 py-2">
                          <div className="flex justify-end gap-1">
                            <Button
                              variante="discreto"
                              tamanho="icone"
                              onClick={() => setEmEdicao(usuario)}
                              aria-label={`Editar ${nome}`}
                              title="Editar"
                            >
                              <Pencil aria-hidden="true" />
                            </Button>
                            {!usuario.is_active ? (
                              <form action={acaoReativar}>
                                <input type="hidden" name="slug" value={slug} />
                                <input type="hidden" name="id" value={usuario.id} />
                                <Button
                                  type="submit"
                                  variante="discreto"
                                  tamanho="icone"
                                  disabled={pendReativar}
                                  title="Reativar"
                                  aria-label={`Reativar ${nome}`}
                                >
                                  <RotateCcw aria-hidden="true" />
                                </Button>
                              </form>
                            ) : (
                              <form action={acaoExcluir}>
                                <input type="hidden" name="slug" value={slug} />
                                <input type="hidden" name="id" value={usuario.id} />
                                <Button
                                  type="submit"
                                  variante="discreto"
                                  tamanho="icone"
                                  disabled={pendExcluir}
                                  title="Desativar"
                                  aria-label={`Desativar ${nome}`}
                                >
                                  <Trash2 aria-hidden="true" />
                                </Button>
                              </form>
                            )}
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
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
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
              perfis={perfis}
              supervisores={supervisores}
              grupos={grupos}
              canais={canaisDisponiveis}
              clusters={clustersDisponiveis}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
