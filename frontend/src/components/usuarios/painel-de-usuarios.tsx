"use client";

import { ChevronLeft, ChevronRight, FileSpreadsheet, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useActionState, useCallback, useEffect, useState, useTransition, type FormEvent } from "react";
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
import { BannerFeedbackAcao } from "@/components/ui/banner-feedback-acao";
import { Button } from "@/components/ui/button";
import { Campo, atributosDoCampo } from "@/components/ui/campo";
import { ModalPadrao } from "@/components/ui/dialog";
import { Drawer } from "@/components/ui/drawer";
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

const FORM_USUARIO = "form-usuario";
const CLASSE_SELECT =
  "h-control-form w-full rounded-md border border-input bg-card px-3 text-sm";
const CLASSE_SELECT_FILTRO =
  "h-control-compact rounded-md border border-input bg-card px-2 text-sm";

export type PaginacaoUsuarios = {
  total: number;
  pagina: number;
  tamanhoPagina: number;
  temAnterior: boolean;
  temProxima: boolean;
  busca?: string;
  canal?: string;
  cluster?: string;
  mostrarInativos?: boolean;
};

type Props = {
  slug: string;
  itens: UsuarioDaEmpresa[];
  podeAlterar: boolean;
  perfis?: OpcaoSimples[];
  supervisores?: OpcaoSimples[];
  grupos?: OpcaoSimples[];
  canais?: string[];
  clusters?: string[];
  paginacao?: PaginacaoUsuarios;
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
  aoPendente,
  perfis,
  supervisores,
  grupos,
  canais,
  clusters,
}: {
  slug: string;
  item: UsuarioDaEmpresa | null;
  aoConcluir: () => void;
  aoPendente: (pendente: boolean) => void;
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

  useEffect(() => {
    aoPendente(enviando);
  }, [enviando, aoPendente]);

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
    <form id={FORM_USUARIO} action={acao} noValidate className="flex flex-col gap-3">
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
              "inline-flex h-control-compact items-center border-b-2 px-3 text-sm font-medium",
              aba === v
                ? "border-foreground text-foreground"
                : "border-transparent text-muted-foreground",
            )}
          >
            {r}
          </button>
        ))}
      </div>

      <div className={aba === "dados" ? "flex flex-col gap-3" : "hidden"}>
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
        <div className="grid gap-3 sm:grid-cols-2">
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
        <div className="grid gap-3 sm:grid-cols-2">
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
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo id="usuario-perfil" rotulo="Perfil CRM" opcional>
            <select
              name="perfil"
              defaultValue={valor("perfil", idDe(item?.perfil ?? item?.perfil_detalhe))}
              className={CLASSE_SELECT}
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
              className={CLASSE_SELECT}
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
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo id="usuario-canal" rotulo="Canal" opcional>
            {canais.length > 0 ? (
              <select
                name="canal"
                defaultValue={valor("canal", item?.canal ?? "")}
                className={CLASSE_SELECT}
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
                className={CLASSE_SELECT}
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
          <fieldset className="rounded-lg border border-border p-3">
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
        <div className="grid gap-3 sm:grid-cols-3">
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

      <div className={aba === "financeiro" ? "flex flex-col gap-3" : "hidden"}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo id="usuario-pix" rotulo="Chave PIX" opcional>
            <Input name="chave_pix" defaultValue={valor("chave_pix", item?.chave_pix ?? "")} />
          </Campo>
          <Campo id="usuario-conta" rotulo="Nome da conta" opcional>
            <Input name="nome_da_conta" defaultValue={valor("nome_da_conta", item?.nome_da_conta ?? "")} />
          </Campo>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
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
        <div className="grid gap-3 sm:col-span-2 sm:grid-cols-3">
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
  paginacao,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const modoServidor = Boolean(paginacao);
  const [pendNav, iniciarNav] = useTransition();

  const [busca, setBusca] = useState(
    () => paginacao?.busca ?? searchParams.get("q") ?? "",
  );
  const [filtroCanal, setFiltroCanal] = useState(
    () => paginacao?.canal ?? searchParams.get("canal") ?? "",
  );
  const [filtroCluster, setFiltroCluster] = useState(
    () => paginacao?.cluster ?? searchParams.get("cluster") ?? "",
  );
  const [mostrarInativos, setMostrarInativos] = useState(
    () => paginacao?.mostrarInativos ?? searchParams.get("inativos") === "1",
  );
  const [emEdicao, setEmEdicao] = useState<UsuarioDaEmpresa | null | undefined>(undefined);
  const [salvando, setSalvando] = useState(false);
  const [aDesativar, setADesativar] = useState<UsuarioDaEmpresa | null>(null);
  const [estReativar, acaoReativar, pendReativar] = useActionState(
    async (prev: EstadoDoUsuario, fd: FormData) => {
      const r = await reativarUsuario(prev, fd);
      if (r.ok) toast.success("Usuário reativado.");
      else if (r.erro) toast.error(r.erro);
      return r;
    },
    USUARIO_INICIAL,
  );
  const [estExcluir, acaoExcluir, pendExcluir] = useActionState(
    async (prev: EstadoDoUsuario, fd: FormData) => {
      const r = await excluirUsuario(prev, fd);
      if (r.ok) {
        toast.success("Usuário desativado.");
        setADesativar(null);
      } else if (r.erro) {
        toast.error(r.erro);
      }
      return r;
    },
    USUARIO_INICIAL,
  );

  const montarUrl = useCallback(
    (patch: {
      q?: string;
      canal?: string;
      cluster?: string;
      inativos?: boolean;
      page?: number;
    }) => {
      const sp = new URLSearchParams(
        typeof window !== "undefined" ? window.location.search : searchParams.toString(),
      );
      if (!sp.get("secao")) sp.set("secao", "usuarios");
      const nextQ = patch.q !== undefined ? patch.q : busca;
      const nextCanal = patch.canal !== undefined ? patch.canal : filtroCanal;
      const nextCluster = patch.cluster !== undefined ? patch.cluster : filtroCluster;
      const nextInativos = patch.inativos !== undefined ? patch.inativos : mostrarInativos;
      const nextPage = patch.page !== undefined ? patch.page : 1;

      if (nextQ.trim()) sp.set("q", nextQ.trim());
      else sp.delete("q");
      if (nextCanal) sp.set("canal", nextCanal);
      else sp.delete("canal");
      if (nextCluster) sp.set("cluster", nextCluster);
      else sp.delete("cluster");
      if (nextInativos) sp.set("inativos", "1");
      else sp.delete("inativos");
      if (nextPage > 1) sp.set("page", String(nextPage));
      else sp.delete("page");

      const qs = sp.toString();
      return qs ? `${pathname}?${qs}` : pathname;
    },
    [busca, filtroCanal, filtroCluster, mostrarInativos, pathname, searchParams],
  );

  const navegarFiltros = useCallback(
    (patch: {
      q?: string;
      canal?: string;
      cluster?: string;
      inativos?: boolean;
      page?: number;
    }) => {
      if (patch.q !== undefined) setBusca(patch.q);
      if (patch.canal !== undefined) setFiltroCanal(patch.canal);
      if (patch.cluster !== undefined) setFiltroCluster(patch.cluster);
      if (patch.inativos !== undefined) setMostrarInativos(patch.inativos);
      const url = montarUrl(patch);
      if (modoServidor) {
        iniciarNav(() => {
          router.push(url);
        });
      } else if (typeof window !== "undefined") {
        window.history.replaceState(null, "", url);
      }
    },
    [modoServidor, montarUrl, router],
  );

  function submeterBusca(e: FormEvent) {
    e.preventDefault();
    navegarFiltros({ q: busca, page: 1 });
  }

  const canaisDisponiveis = canais.length
    ? canais
    : [...new Set(itens.map((i) => i.canal).filter(Boolean) as string[])].sort();
  const clustersDisponiveis = clusters.length
    ? clusters
    : [...new Set(itens.map((i) => i.cluster).filter(Boolean) as string[])].sort();

  const inativos = itens.filter((item) => !item.is_active).length;
  const termo = semAcentos(busca.trim());
  const visiveis = modoServidor
    ? itens
    : itens.filter((item) => {
        if (!mostrarInativos && !item.is_active) return false;
        if (filtroCanal && item.canal !== filtroCanal) return false;
        if (filtroCluster && item.cluster !== filtroCluster) return false;
        if (!termo) return true;
        return semAcentos(
          `${item.username} ${item.nome_completo ?? ""} ${item.first_name} ${item.last_name} ${item.email ?? ""} ${item.perfil_nome ?? ""} ${item.canal ?? ""} ${item.cluster ?? ""}`,
        ).includes(termo);
      });

  const temFiltroAtivo = Boolean(
    busca.trim() || filtroCanal || filtroCluster || mostrarInativos,
  );
  const totalPaginas = paginacao
    ? Math.max(1, Math.ceil(paginacao.total / paginacao.tamanhoPagina))
    : 1;
  const inicioFaixa =
    paginacao && paginacao.total > 0
      ? (paginacao.pagina - 1) * paginacao.tamanhoPagina + 1
      : 0;
  const fimFaixa = paginacao
    ? Math.min(paginacao.total, paginacao.pagina * paginacao.tamanhoPagina)
    : visiveis.length;

  const botaoNovo = podeAlterar ? (
    <Button tamanho="pequeno" onClick={() => setEmEdicao(null)}>
      <Plus aria-hidden="true" />
      Novo usuário
    </Button>
  ) : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <form onSubmit={submeterBusca} className="flex min-w-44 flex-1 items-center gap-1.5 sm:max-w-xs">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={busca}
              onChange={(e) => {
                const v = e.target.value;
                setBusca(v);
                if (!modoServidor) navegarFiltros({ q: v, page: 1 });
              }}
              placeholder="Buscar usuário…"
              aria-label="Buscar usuário"
              className="h-control-compact pl-8"
            />
          </div>
          {modoServidor ? (
            <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendNav}>
              {pendNav ? "…" : "Filtrar"}
            </Button>
          ) : null}
        </form>

        {canaisDisponiveis.length > 0 ? (
          <select
            value={filtroCanal}
            onChange={(e) => navegarFiltros({ canal: e.target.value, page: 1 })}
            className={CLASSE_SELECT_FILTRO}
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
            onChange={(e) => navegarFiltros({ cluster: e.target.value, page: 1 })}
            className={CLASSE_SELECT_FILTRO}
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

        {modoServidor || inativos > 0 ? (
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground select-none">
            <input
              type="checkbox"
              checked={mostrarInativos}
              onChange={(e) => navegarFiltros({ inativos: e.target.checked, page: 1 })}
              className="size-3.5 accent-primary"
            />
            {modoServidor ? "Incluir inativos" : `Inativos (${inativos})`}
          </label>
        ) : null}

        <div className="ml-auto flex items-center gap-1.5">
          {botaoNovo}
          <Button asChild tamanho="pequeno" variante="contorno">
            <a
              href={`/t/${slug}/governanca/usuarios-exportar`}
              onClick={() => toast.info("Exportando lista de usuários…")}
            >
              <FileSpreadsheet className="size-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Exportar</span>
            </a>
          </Button>
        </div>
      </div>

      {estReativar.erro ? (
        <BannerFeedbackAcao estado={estReativar} mensagemSucessoPadrao="Usuário reativado." />
      ) : null}
      {estExcluir.erro ? (
        <BannerFeedbackAcao estado={estExcluir} mensagemSucessoPadrao="Usuário desativado." />
      ) : null}

      {!temFiltroAtivo && itens.length === 0 ? (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed border-border px-4 py-8 text-center">
          <p className="max-w-md text-sm leading-6 text-muted-foreground">
            Nenhum usuário listado nesta empresa.
          </p>
          {botaoNovo}
        </div>
      ) : visiveis.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
          Nenhum resultado para os filtros aplicados.
        </p>
      ) : (
        <>
          <AreaTabela className="hidden md:block">
            <TabelaOperacional className="min-w-0 table-fixed">
              <CabecalhoTabela>
                <tr>
                  <Th className="w-[34%]">Usuário</Th>
                  <Th className="w-[22%]">Perfil</Th>
                  <Th className="w-[22%]">Canal / Cluster</Th>
                  <Th className="w-[12%]">Situação</Th>
                  {podeAlterar ? (
                    <Th className="w-[96px] text-right">
                      <span className="sr-only">Ações</span>
                    </Th>
                  ) : null}
                </tr>
              </CabecalhoTabela>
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
                  const canalCluster =
                    [usuario.canal, usuario.cluster].filter(Boolean).join(" · ") || "—";
                  return (
                    <LinhaTabela
                      key={usuario.id}
                      className={usuario.is_active ? undefined : "text-muted-foreground"}
                    >
                      <Td>
                        <span className="block truncate font-medium" title={nome}>
                          {nome}
                        </span>
                        <p className="mt-0.5 truncate font-mono text-xs text-muted-foreground">
                          {usuario.username}
                        </p>
                      </Td>
                      <Td className="truncate" title={perfilNome}>
                        {perfilNome}
                      </Td>
                      <Td className="truncate text-xs" title={canalCluster}>
                        {canalCluster}
                      </Td>
                      <Td>
                        <BadgeStatus tom={usuario.is_active ? "positivo" : "neutro"}>
                          {usuario.is_active ? "Ativo" : "Inativo"}
                        </BadgeStatus>
                      </Td>
                      {podeAlterar ? (
                        <Td>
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
                              <Button
                                type="button"
                                variante="discreto"
                                tamanho="icone"
                                disabled={pendExcluir}
                                title="Desativar"
                                aria-label={`Desativar ${nome}`}
                                onClick={() => setADesativar(usuario)}
                              >
                                <Trash2 aria-hidden="true" />
                              </Button>
                            )}
                          </div>
                        </Td>
                      ) : null}
                    </LinhaTabela>
                  );
                })}
              </tbody>
            </TabelaOperacional>
          </AreaTabela>

          <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto md:hidden">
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
              const canalCluster =
                [usuario.canal, usuario.cluster].filter(Boolean).join(" · ") || "—";
              return (
                <article
                  key={usuario.id}
                  className={cn(
                    "flex flex-col gap-2 rounded-xl border border-border bg-card p-3",
                    !usuario.is_active && "opacity-75",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{nome}</p>
                      <p className="truncate font-mono text-xs text-muted-foreground">
                        {usuario.username}
                      </p>
                    </div>
                    <BadgeStatus tom={usuario.is_active ? "positivo" : "neutro"}>
                      {usuario.is_active ? "Ativo" : "Inativo"}
                    </BadgeStatus>
                  </div>
                  <p className="truncate text-xs text-muted-foreground">
                    {perfilNome} · {canalCluster}
                  </p>
                  {podeAlterar ? (
                    <div className="flex items-center justify-end gap-1.5 border-t border-border/60 pt-2">
                      <Button
                        variante="contorno"
                        tamanho="pequeno"
                        onClick={() => setEmEdicao(usuario)}
                      >
                        Editar
                      </Button>
                      {!usuario.is_active ? (
                        <form action={acaoReativar}>
                          <input type="hidden" name="slug" value={slug} />
                          <input type="hidden" name="id" value={usuario.id} />
                          <Button
                            type="submit"
                            variante="contorno"
                            tamanho="pequeno"
                            disabled={pendReativar}
                          >
                            Reativar
                          </Button>
                        </form>
                      ) : (
                        <Button
                          type="button"
                          variante="contorno"
                          tamanho="pequeno"
                          disabled={pendExcluir}
                          onClick={() => setADesativar(usuario)}
                        >
                          Desativar
                        </Button>
                      )}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        </>
      )}

      {paginacao && paginacao.total > 0 ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
          <span className="tabular-nums">
            Mostrando {inicioFaixa}–{fimFaixa} de {paginacao.total} · pág. {paginacao.pagina}/
            {totalPaginas}
          </span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              disabled={!paginacao.temAnterior || pendNav}
              onClick={() => navegarFiltros({ page: Math.max(1, paginacao.pagina - 1) })}
            >
              <ChevronLeft className="size-3.5" aria-hidden="true" />
              Anterior
            </Button>
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              disabled={!paginacao.temProxima || pendNav}
              onClick={() => navegarFiltros({ page: paginacao.pagina + 1 })}
            >
              Próxima
              <ChevronRight className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}

      <Drawer
        aberto={emEdicao !== undefined}
        onAbertoChange={(aberto) => {
          if (!aberto) {
            setEmEdicao(undefined);
            setSalvando(false);
          }
        }}
        titulo={emEdicao ? "Editar usuário" : "Novo usuário"}
        tamanho="lg"
        rotuloAcao="Salvar"
        formId={FORM_USUARIO}
        loading={salvando}
      >
        {emEdicao !== undefined ? (
          <Formulario
            key={emEdicao?.id ?? "novo"}
            slug={slug}
            item={emEdicao}
            aoConcluir={() => setEmEdicao(undefined)}
            aoPendente={setSalvando}
            perfis={perfis}
            supervisores={supervisores}
            grupos={grupos}
            canais={canaisDisponiveis}
            clusters={clustersDisponiveis}
          />
        ) : null}
      </Drawer>

      <ModalPadrao
        aberto={aDesativar !== null}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendExcluir) setADesativar(null);
        }}
        titulo="Desativar usuário"
        subtitulo={
          aDesativar
            ? aDesativar.nome_completo?.trim() || aDesativar.username
            : undefined
        }
        rotuloAcao="Desativar"
        varianteAcao="perigo"
        loading={pendExcluir}
        formId="form-desativar-usuario"
      >
        <p className="text-sm leading-6 text-muted-foreground">
          O acesso fica inativo até uma reativação.
        </p>
        {aDesativar ? (
          <form id="form-desativar-usuario" action={acaoExcluir} className="hidden">
            <input type="hidden" name="slug" value={slug} />
            <input type="hidden" name="id" value={aDesativar.id} />
          </form>
        ) : null}
      </ModalPadrao>
    </div>
  );
}
