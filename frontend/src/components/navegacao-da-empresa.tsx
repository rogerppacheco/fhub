"use client";

import {
  BookOpen,
  Building2,
  ChevronDown,
  ClipboardCheck,
  CreditCard,
  Filter,
  FolderUp,
  Gauge,
  LayoutDashboard,
  MessageCircle,
  Settings2,
  ShoppingCart,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  Workflow,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { useSidebar } from "@/components/sidebar-contexto";
import { cn } from "@/lib/utils";

type ItemNav = {
  rotulo: string;
  icone: LucideIcon;
  /** Caminho relativo ao início da empresa (`/t/[slug]`). */
  caminho: string;
};

type GrupoNav = {
  id: string;
  rotulo: string;
  itens: ItemNav[];
};

/** Itens soltos no topo (fora de accordion). */
const RAIZ: ItemNav[] = [{ rotulo: "Visão geral", icone: LayoutDashboard, caminho: "" }];

/** Grupos correlatos — ordem e rótulos da Etapa 1 UX. */
const GRUPOS: GrupoNav[] = [
  {
    id: "comercial",
    rotulo: "Comercial",
    itens: [
      { rotulo: "Cadastros", icone: BookOpen, caminho: "/cadastros" },
      { rotulo: "Clientes", icone: Users, caminho: "/clientes" },
      { rotulo: "Vendas", icone: ShoppingCart, caminho: "/vendas" },
      { rotulo: "Funil", icone: Filter, caminho: "/funil" },
      { rotulo: "Comissão", icone: Wallet, caminho: "/comissao" },
    ],
  },
  {
    id: "operacao",
    rotulo: "Operação",
    itens: [
      { rotulo: "Esteira", icone: Workflow, caminho: "/esteira" },
      { rotulo: "Auditoria", icone: ClipboardCheck, caminho: "/auditoria" },
      { rotulo: "Qualidade", icone: ClipboardCheck, caminho: "/qualidade" },
      { rotulo: "Bônus M10", icone: Wallet, caminho: "/bonus-m10" },
      { rotulo: "Boas Vindas", icone: MessageCircle, caminho: "/boas-vindas" },
      { rotulo: "Antecipar Inst.", icone: Workflow, caminho: "/antecipar-instalacao" },
      { rotulo: "Controle TTs", icone: UserCheck, caminho: "/controle-tts" },
      { rotulo: "Performance", icone: Gauge, caminho: "/performance" },
    ],
  },
  {
    id: "equipe",
    rotulo: "Equipe",
    itens: [{ rotulo: "Presença", icone: UserCheck, caminho: "/presenca" }],
  },
  {
    id: "dados",
    rotulo: "Dados",
    itens: [
      { rotulo: "Importações", icone: FolderUp, caminho: "/importacoes" },
      { rotulo: "Vertical", icone: Building2, caminho: "/vertical" },
    ],
  },
  {
    id: "conteudo",
    rotulo: "Conteúdo",
    itens: [
      { rotulo: "Apoia", icone: BookOpen, caminho: "/apoia" },
      { rotulo: "Conhecimento IA", icone: BookOpen, caminho: "/conhecimento-ia" },
      { rotulo: "Informa", icone: MessageCircle, caminho: "/informa" },
    ],
  },
  {
    id: "canais",
    rotulo: "Canais",
    itens: [{ rotulo: "WhatsApp", icone: MessageCircle, caminho: "/whatsapp" }],
  },
  {
    id: "administracao",
    rotulo: "Administração",
    itens: [
      { rotulo: "Configurações", icone: Settings2, caminho: "/governanca" },
      { rotulo: "Usuários", icone: UserCog, caminho: "/usuarios" },
      { rotulo: "Meu Plano", icone: CreditCard, caminho: "/meu-plano" },
    ],
  },
];

type ItemResolvido = ItemNav & { href: string; ativa: boolean };

function itemAtivo(atual: string, inicio: string, caminho: string) {
  const href = `${inicio}${caminho}`;
  if (caminho === "") return atual === href;
  return atual === href || atual.startsWith(`${href}/`);
}

function resolverItens(itens: ItemNav[], slug: string, atual: string): ItemResolvido[] {
  const inicio = `/t/${slug}`;
  return itens.map((item) => {
    const href = `${inicio}${item.caminho}`;
    return { ...item, href, ativa: itemAtivo(atual, inicio, item.caminho) };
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
}: {
  item: ItemResolvido;
  compacto?: boolean;
  soIcone?: boolean;
}) {
  const Icone = item.icone;
  return (
    <Link
      href={item.href}
      title={soIcone ? item.rotulo : undefined}
      aria-label={soIcone ? item.rotulo : undefined}
      aria-current={item.ativa ? "page" : undefined}
      className={estiloLink(
        item.ativa,
        cn(
          compacto && "h-control-compact gap-2 px-2.5 whitespace-nowrap",
          soIcone && "h-control-compact justify-center px-0",
        ),
      )}
    >
      <Icone className="size-4 shrink-0" aria-hidden="true" />
      {soIcone ? <span className="sr-only">{item.rotulo}</span> : item.rotulo}
    </Link>
  );
}

/** Menu lateral da empresa (telas largas) — grupos em accordion. */
export function NavegacaoDaEmpresa({ slug }: { slug: string }) {
  const atual = usePathname();
  const sidebar = useSidebar();
  const colapsada = Boolean(sidebar?.colapsada);
  const raiz = useMemo(() => resolverItens(RAIZ, slug, atual), [slug, atual]);
  const grupos = useMemo(
    () =>
      GRUPOS.map((g) => {
        const itens = resolverItens(g.itens, slug, atual);
        return { ...g, itens, temAtivo: itens.some((i) => i.ativa) };
      }),
    [slug, atual],
  );

  const grupoAtivoId = grupos.find((g) => g.temAtivo)?.id ?? null;
  const [abertos, setAbertos] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!grupoAtivoId) return;
    setAbertos((prev) => (prev[grupoAtivoId] ? prev : { ...prev, [grupoAtivoId]: true }));
  }, [grupoAtivoId]);

  function alternar(id: string) {
    setAbertos((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  if (colapsada) {
    const leaves = [...raiz, ...grupos.flatMap((g) => g.itens)];
    return (
      <nav aria-label="Módulos da empresa" className="flex flex-col gap-0.5">
        {leaves.map((item) => (
          <LinkNav key={item.href} item={item} soIcone />
        ))}
      </nav>
    );
  }

  return (
    <nav aria-label="Módulos da empresa" className="flex flex-col gap-0.5">
      {raiz.map((item) => (
        <LinkNav key={item.href} item={item} />
      ))}

      {grupos.map((grupo) => {
        const aberto = Boolean(abertos[grupo.id] ?? grupo.temAtivo);
        return (
          <div key={grupo.id} className="mt-1.5">
            <button
              type="button"
              aria-expanded={aberto}
              onClick={() => alternar(grupo.id)}
              className={cn(
                "flex h-control-compact w-full items-center justify-between rounded-md px-2.5 text-left text-[11px] font-semibold tracking-wide text-muted-foreground uppercase outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40",
                grupo.temAtivo && "text-foreground",
              )}
            >
              <span>{grupo.rotulo}</span>
              <ChevronDown
                className={cn("size-3.5 shrink-0 transition-transform", aberto && "rotate-180")}
                aria-hidden="true"
              />
            </button>
            {aberto ? (
              <div className="mt-0.5 ml-2 flex flex-col gap-0.5 border-l border-border pl-1">
                {grupo.itens.map((item) => (
                  <LinkNav key={item.href} item={item} />
                ))}
              </div>
            ) : null}
          </div>
        );
      })}
    </nav>
  );
}

/** Faixa horizontal (mobile): só leaves, mesma ordem, sem accordion. */
export function NavegacaoCompacta({ slug }: { slug: string }) {
  const atual = usePathname();
  const leaves = useMemo(() => {
    const itens = [...RAIZ, ...GRUPOS.flatMap((g) => g.itens)];
    return resolverItens(itens, slug, atual);
  }, [slug, atual]);

  return (
    <nav aria-label="Módulos da empresa" className="flex gap-1 overflow-x-auto px-3 py-1.5 sm:px-4">
      {leaves.map((item) => (
        <LinkNav key={item.href} item={item} compacto />
      ))}
    </nav>
  );
}
