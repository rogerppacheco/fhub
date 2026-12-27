"use client";

import {
  Award,
  BrainCircuit,
  Building2,
  CalendarClock,
  ChevronDown,
  ClipboardCheck,
  CreditCard,
  Filter,
  FolderUp,
  Gauge,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Bot,
  MessageCircle,
  MessageSquare,
  Settings2,
  ShieldCheck,
  ShoppingCart,
  UserCheck,
  Users,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { useSidebar } from "@/components/sidebar-contexto";
import type { Empresa, Usuario } from "@/lib/modelos";
import { cn } from "@/lib/utils";

type PermissoesNav = {
  podeVerEquipe: boolean;
  podeVerFunil: boolean;
  administraEmpresa: boolean;
  features: Record<string, unknown>;
};

type ItemNavDef = {
  rotulo: string;
  icone: LucideIcon;
  /** Caminho relativo ao início da empresa (`/t/[slug]`), sem query string. */
  caminho: string;
  /** Query string opcional aplicada ao link (ex.: `?aba=equipe`). */
  query?: (perm: PermissoesNav) => string;
  /** Chave opcional em `empresa.features`; se `false` explícito, oculta o item. */
  featureKey?: string;
  /** Regra opcional de visibilidade baseada no RBAC do usuário. */
  visivel?: (perm: PermissoesNav) => boolean;
};

type GrupoNavDef = {
  id: string;
  rotulo: string;
  icone: LucideIcon;
  itens: ItemNavDef[];
};

const ITEM_INICIO: ItemNavDef = {
  rotulo: "Início",
  icone: LayoutDashboard,
  caminho: "",
};

const GRUPOS_DEF: GrupoNavDef[] = [
  {
    id: "comercial",
    rotulo: "Comercial",
    icone: ShoppingCart,
    itens: [
      {
        rotulo: "Assistente",
        icone: Bot,
        caminho: "/assistente",
      },
      {
        rotulo: "Vendas",
        icone: ShoppingCart,
        caminho: "/vendas",
        query: (p) => (p.podeVerEquipe ? "?aba=equipe" : ""),
        featureKey: "vendas",
      },
      {
        rotulo: "Clientes",
        icone: Users,
        caminho: "/clientes",
        featureKey: "clientes",
      },
      {
        rotulo: "Funil",
        icone: Filter,
        caminho: "/funil",
        featureKey: "funil",
        visivel: (p) => p.podeVerFunil,
      },
      {
        rotulo: "WhatsApp",
        icone: MessageSquare,
        caminho: "/whatsapp",
        featureKey: "whatsapp",
        visivel: (p) => p.podeVerFunil,
      },
      {
        rotulo: "Comissão",
        icone: Wallet,
        caminho: "/comissao",
        featureKey: "comissao",
      },
    ],
  },
  {
    id: "operacao",
    rotulo: "Operação",
    icone: Workflow,
    itens: [
      {
        rotulo: "Esteira",
        icone: Workflow,
        caminho: "/esteira",
        featureKey: "esteira",
      },
      {
        rotulo: "Auditoria",
        icone: ClipboardCheck,
        caminho: "/auditoria",
        featureKey: "auditoria",
      },
      {
        rotulo: "Antecipar Inst.",
        icone: CalendarClock,
        caminho: "/antecipar-instalacao",
        featureKey: "antecipar_instalacao",
      },
      {
        rotulo: "Boas Vindas",
        icone: MessageCircle,
        caminho: "/boas-vindas",
        featureKey: "boas_vindas",
      },
      {
        rotulo: "Controle de TTs",
        icone: UserCheck,
        caminho: "/controle-tts",
        featureKey: "controle_tts",
      },
    ],
  },
  {
    id: "qualidade-metas",
    rotulo: "Qualidade & Metas",
    icone: Gauge,
    itens: [
      {
        rotulo: "Qualidade",
        icone: ShieldCheck,
        caminho: "/qualidade",
        featureKey: "qualidade",
      },
      {
        rotulo: "Bônus M10",
        icone: Award,
        caminho: "/bonus-m10",
        featureKey: "bonus_m10",
      },
      {
        rotulo: "Performance",
        icone: Gauge,
        caminho: "/performance",
        featureKey: "performance",
      },
    ],
  },
  {
    id: "gestao-base",
    rotulo: "Gestão & Base",
    icone: Building2,
    itens: [
      {
        rotulo: "Presença",
        icone: UserCheck,
        caminho: "/presenca",
        featureKey: "presenca",
      },
      {
        rotulo: "Vertical",
        icone: Building2,
        caminho: "/vertical",
        featureKey: "vertical",
      },
      {
        rotulo: "Importações",
        icone: FolderUp,
        caminho: "/importacoes",
        featureKey: "importacoes",
        visivel: (p) => p.podeVerEquipe,
      },
      {
        rotulo: "Informa",
        icone: Megaphone,
        caminho: "/informa",
        featureKey: "informa",
      },
      {
        rotulo: "Apoia",
        icone: LifeBuoy,
        caminho: "/apoia",
        featureKey: "apoia",
      },
      {
        rotulo: "Conhecimento IA",
        icone: BrainCircuit,
        caminho: "/conhecimento-ia",
        featureKey: "conhecimento_ia",
        visivel: (p) => p.administraEmpresa || p.podeVerEquipe,
      },
    ],
  },
];

const RODAPE_DEF: ItemNavDef[] = [
  {
    rotulo: "Meu Plano",
    icone: CreditCard,
    caminho: "/meu-plano",
    visivel: (p) => p.administraEmpresa,
  },
  {
    rotulo: "Configurações",
    icone: Settings2,
    caminho: "/governanca",
    query: (p) => (p.administraEmpresa ? "" : "?secao=cadastros_gerais"),
    visivel: (p) => p.administraEmpresa || p.podeVerEquipe,
  },
];

type ItemResolvido = {
  rotulo: string;
  icone: LucideIcon;
  caminho: string;
  href: string;
  ativa: boolean;
};

type GrupoResolvido = {
  id: string;
  rotulo: string;
  icone: LucideIcon;
  itens: ItemResolvido[];
  temAtivo: boolean;
};

function extrairPermissoes(usuario?: Usuario, empresa?: Empresa): PermissoesNav {
  const global = Boolean(usuario?.global);
  const administraEmpresa = global || Boolean(usuario?.administra_empresa);
  const podeVerEquipe =
    global ||
    (usuario?.pode_ver_equipe !== undefined
      ? Boolean(usuario.pode_ver_equipe)
      : administraEmpresa);
  const podeVerFunil =
    global ||
    (usuario?.pode_ver_funil !== undefined ? Boolean(usuario.pode_ver_funil) : true);
  return {
    podeVerEquipe,
    podeVerFunil,
    administraEmpresa,
    features: empresa?.features ?? {},
  };
}

function itemPermitido(item: ItemNavDef, perm: PermissoesNav): boolean {
  if (item.featureKey && perm.features[item.featureKey] === false) return false;
  if (item.visivel && !item.visivel(perm)) return false;
  return true;
}

function itemAtivo(atual: string, inicio: string, caminho: string) {
  const base = `${inicio}${caminho}`;
  if (caminho === "") return atual === base;
  return atual === base || atual.startsWith(`${base}/`);
}

function resolverItens(
  itens: ItemNavDef[],
  slug: string,
  atual: string,
  perm: PermissoesNav,
): ItemResolvido[] {
  const inicio = `/t/${slug}`;
  return itens
    .filter((item) => itemPermitido(item, perm))
    .map((item) => {
      const q = item.query ? item.query(perm) : "";
      const href = `${inicio}${item.caminho}${q}`;
      return {
        rotulo: item.rotulo,
        icone: item.icone,
        caminho: item.caminho,
        href,
        ativa: itemAtivo(atual, inicio, item.caminho),
      };
    });
}

function estiloLink(ativa: boolean, extra?: string) {
  return cn(
    "relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
    ativa
      ? "bg-nav-ativa text-accent-foreground before:absolute before:top-1 before:bottom-1 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
      : "text-muted-foreground hover:bg-muted hover:text-foreground",
    extra,
  );
}

function LinkNav({
  item,
  compacto,
  soIcone,
  onClick,
}: {
  item: ItemResolvido;
  compacto?: boolean;
  soIcone?: boolean;
  onClick?: () => void;
}) {
  const Icone = item.icone;
  return (
    <Link
      href={item.href}
      onClick={onClick}
      title={soIcone ? item.rotulo : undefined}
      aria-label={soIcone ? item.rotulo : undefined}
      aria-current={item.ativa ? "page" : undefined}
      className={estiloLink(
        item.ativa,
        cn(
          compacto && "h-control-compact gap-2 px-2.5 whitespace-nowrap",
          soIcone && "h-9 w-9 justify-center px-0 mx-auto",
        ),
      )}
    >
      <Icone className="size-4 shrink-0" aria-hidden="true" />
      {soIcone ? <span className="sr-only">{item.rotulo}</span> : item.rotulo}
    </Link>
  );
}

type FlyoutState = {
  grupo: GrupoResolvido;
  top: number;
  left: number;
};

type PropsNav = {
  slug: string;
  usuario?: Usuario;
  empresa?: Empresa;
};

/** Menu lateral da empresa (telas largas) — 5 grupos + rodapé fixo + flyout no modo recolhido. */
export function NavegacaoDaEmpresa({ slug, usuario, empresa }: PropsNav) {
  const atual = usePathname();
  const sidebar = useSidebar();
  const colapsada = Boolean(sidebar?.colapsada);

  const perm = useMemo(() => extrairPermissoes(usuario, empresa), [usuario, empresa]);

  const inicio = useMemo(
    () => resolverItens([ITEM_INICIO], slug, atual, perm)[0],
    [slug, atual, perm],
  );

  const grupos = useMemo<GrupoResolvido[]>(
    () =>
      GRUPOS_DEF.map((g) => {
        const itens = resolverItens(g.itens, slug, atual, perm);
        return {
          id: g.id,
          rotulo: g.rotulo,
          icone: g.icone,
          itens,
          temAtivo: itens.some((i) => i.ativa),
        };
      }).filter((g) => g.itens.length > 0),
    [slug, atual, perm],
  );

  const rodape = useMemo(
    () => resolverItens(RODAPE_DEF, slug, atual, perm),
    [slug, atual, perm],
  );

  const grupoAtivoId = grupos.find((g) => g.temAtivo)?.id ?? null;
  const [abertos, setAbertos] = useState<Record<string, boolean>>(() =>
    grupoAtivoId ? { [grupoAtivoId]: true } : { comercial: true },
  );
  const [prevGrupoAtivoId, setPrevGrupoAtivoId] = useState<string | null>(grupoAtivoId);

  if (grupoAtivoId !== prevGrupoAtivoId) {
    setPrevGrupoAtivoId(grupoAtivoId);
    if (grupoAtivoId && !abertos[grupoAtivoId]) {
      setAbertos((prev) => ({ ...prev, [grupoAtivoId]: true }));
    }
  }

  function alternar(id: string) {
    setAbertos((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  // --- Flyout popover (modo recolhido) renderizado em portal `position: fixed` ---
  const [flyout, setFlyout] = useState<FlyoutState | null>(null);
  const timerFecharRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flyoutRef = useRef<HTMLDivElement | null>(null);
  const gatilhoAtivoRef = useRef<HTMLButtonElement | null>(null);

  const cancelarFechamento = useCallback(() => {
    if (timerFecharRef.current) {
      clearTimeout(timerFecharRef.current);
      timerFecharRef.current = null;
    }
  }, []);

  const agendarFechamento = useCallback(() => {
    cancelarFechamento();
    timerFecharRef.current = setTimeout(() => {
      setFlyout(null);
    }, 180);
  }, [cancelarFechamento]);

  const abrirFlyout = useCallback(
    (grupo: GrupoResolvido, botao: HTMLButtonElement) => {
      cancelarFechamento();
      gatilhoAtivoRef.current = botao;
      const rect = botao.getBoundingClientRect();
      const alturaEstimada = 44 + grupo.itens.length * 36;
      const margem = 12;
      const maxTop = Math.max(margem, window.innerHeight - alturaEstimada - margem);
      const top = Math.min(Math.max(margem, rect.top - 4), maxTop);
      setFlyout({
        grupo,
        top,
        left: rect.right + 10,
      });
    },
    [cancelarFechamento],
  );

  // Fecha flyout ao mudar de rota, expandir sidebar, pressionar Escape ou clicar fora
  const chaveFlyout = `${atual}|${colapsada ? "1" : "0"}`;
  const [prevChaveFlyout, setPrevChaveFlyout] = useState(chaveFlyout);
  if (chaveFlyout !== prevChaveFlyout) {
    setPrevChaveFlyout(chaveFlyout);
    if (flyout !== null) setFlyout(null);
  }

  useEffect(() => {
    if (!flyout) return;
    function aoTecla(e: KeyboardEvent) {
      if (e.key === "Escape") setFlyout(null);
    }
    function aoCliqueFora(e: MouseEvent) {
      const alvo = e.target as Node;
      if (flyoutRef.current?.contains(alvo)) return;
      if (gatilhoAtivoRef.current?.contains(alvo)) return;
      setFlyout(null);
    }
    window.addEventListener("keydown", aoTecla);
    window.addEventListener("mousedown", aoCliqueFora);
    return () => {
      window.removeEventListener("keydown", aoTecla);
      window.removeEventListener("mousedown", aoCliqueFora);
    };
  }, [flyout]);

  useEffect(() => () => cancelarFechamento(), [cancelarFechamento]);

  if (colapsada) {
    return (
      <nav
        aria-label="Módulos da empresa"
        className="flex h-full min-h-0 flex-col items-center justify-between"
      >
        <div className="flex w-full flex-col items-center gap-1">
          {inicio ? <LinkNav item={inicio} soIcone /> : null}

          <span aria-hidden="true" className="my-1 h-px w-6 bg-border" />

          {grupos.map((grupo) => {
            const itemAtivo = grupo.itens.find((item) => item.ativa);
            const IconeGrupo = itemAtivo?.icone ?? grupo.icone;
            const aberto = flyout?.grupo.id === grupo.id;
            return (
              <button
                key={grupo.id}
                type="button"
                aria-label={grupo.rotulo}
                aria-haspopup="menu"
                aria-expanded={aberto}
                title={grupo.rotulo}
                onMouseEnter={(e) => abrirFlyout(grupo, e.currentTarget)}
                onMouseLeave={agendarFechamento}
                onFocus={(e) => abrirFlyout(grupo, e.currentTarget)}
                onClick={(e) => {
                  if (aberto) {
                    setFlyout(null);
                  } else {
                    abrirFlyout(grupo, e.currentTarget);
                  }
                }}
                className={cn(
                  "relative flex size-9 items-center justify-center rounded-md outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
                  grupo.temAtivo || aberto
                    ? "bg-nav-ativa text-accent-foreground before:absolute before:top-1.5 before:bottom-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                <IconeGrupo className="size-4 shrink-0" aria-hidden="true" />
              </button>
            );
          })}
        </div>

        {rodape.length > 0 ? (
          <div className="mt-auto flex w-full flex-col items-center gap-1 border-t border-border pt-2">
            {rodape.map((item) => (
              <LinkNav key={item.href} item={item} soIcone />
            ))}
          </div>
        ) : null}

        {flyout && typeof document !== "undefined"
          ? createPortal(
              <div
                ref={flyoutRef}
                role="menu"
                aria-label={flyout.grupo.rotulo}
                onMouseEnter={cancelarFechamento}
                onMouseLeave={agendarFechamento}
                style={{ top: flyout.top, left: flyout.left }}
                className="fixed z-50 min-w-[216px] animate-[surgir_120ms_ease-out] rounded-lg border border-border bg-card p-1.5 text-foreground shadow-flutuante"
              >
                {/* Ponte invisível à esquerda para evitar fechamento ao atravessar o gap */}
                <span
                  aria-hidden="true"
                  className="absolute top-0 bottom-0 -left-3 w-3"
                />
                <div className="border-b border-border px-2.5 py-1.5 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
                  {flyout.grupo.rotulo}
                </div>
                <div className="mt-1 flex flex-col gap-0.5">
                  {flyout.grupo.itens.map((item) => (
                    <LinkNav
                      key={item.href}
                      item={item}
                      onClick={() => setFlyout(null)}
                    />
                  ))}
                </div>
              </div>,
              document.body,
            )
          : null}
      </nav>
    );
  }

  return (
    <nav
      aria-label="Módulos da empresa"
      className="flex h-full min-h-0 flex-col"
    >
      <div className="scrollbar-fina flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto pr-0.5">
        {inicio ? <LinkNav item={inicio} /> : null}

        {grupos.map((grupo) => {
          const aberto = Boolean(abertos[grupo.id] ?? grupo.temAtivo);
          const IconeGrupo = grupo.icone;
          return (
            <div key={grupo.id} className="mt-1.5">
              <button
                type="button"
                aria-expanded={aberto}
                onClick={() => alternar(grupo.id)}
                className={cn(
                  "flex h-control-compact w-full items-center gap-2 rounded-md px-2.5 text-left text-[11px] font-semibold tracking-wide uppercase outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40",
                  grupo.temAtivo ? "text-foreground" : "text-muted-foreground",
                )}
              >
                <IconeGrupo className="size-3.5 shrink-0 opacity-80" aria-hidden="true" />
                <span className="truncate">{grupo.rotulo}</span>
                <ChevronDown
                  className={cn(
                    "ml-auto size-3.5 shrink-0 transition-transform duration-150",
                    aberto && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </button>
              <div
                className={cn(
                  "grid transition-[grid-template-rows,opacity] duration-150 ease-out",
                  aberto ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
                )}
              >
                <div className="overflow-hidden">
                  <div className="mt-0.5 ml-3 flex flex-col gap-0.5 border-l border-border pl-1.5">
                    {grupo.itens.map((item) => (
                      <LinkNav key={item.href} item={item} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {rodape.length > 0 ? (
        <div className="mt-2 flex shrink-0 flex-col gap-0.5 border-t border-border pt-2">
          {rodape.map((item) => (
            <LinkNav key={item.href} item={item} />
          ))}
        </div>
      ) : null}
    </nav>
  );
}

/** Faixa horizontal (mobile): mesmos itens permitidos, sem accordion. */
export function NavegacaoCompacta({ slug, usuario, empresa }: PropsNav) {
  const atual = usePathname();
  const perm = useMemo(() => extrairPermissoes(usuario, empresa), [usuario, empresa]);
  const leaves = useMemo(() => {
    const todos = [
      ITEM_INICIO,
      ...GRUPOS_DEF.flatMap((g) => g.itens),
      ...RODAPE_DEF,
    ];
    return resolverItens(todos, slug, atual, perm);
  }, [slug, atual, perm]);

  return (
    <nav aria-label="Módulos da empresa" className="flex gap-1 overflow-x-auto px-3 py-1.5 sm:px-4">
      {leaves.map((item) => (
        <LinkNav key={item.href} item={item} compacto />
      ))}
    </nav>
  );
}
