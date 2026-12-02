"use client";

import {
  BookOpen,
  Building2,
  ClipboardCheck,
  Filter,
  FolderUp,
  Gauge,
  LayoutDashboard,
  MessageCircle,
  Shield,
  ShoppingCart,
  UserCheck,
  UserCog,
  Users,
  Wallet,
  Workflow,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

/** Telas que já existem nesta interface; o caminho é relativo ao início da empresa. */
const TELAS = [
  { rotulo: "Visão geral", icone: LayoutDashboard, caminho: "" },
  { rotulo: "Cadastros", icone: BookOpen, caminho: "/cadastros" },
  { rotulo: "Clientes", icone: Users, caminho: "/clientes" },
  { rotulo: "Vendas", icone: ShoppingCart, caminho: "/vendas" },
  { rotulo: "Esteira", icone: Workflow, caminho: "/esteira" },
  { rotulo: "Auditoria", icone: ClipboardCheck, caminho: "/auditoria" },
  { rotulo: "Funil", icone: Filter, caminho: "/funil" },
  { rotulo: "Comissão", icone: Wallet, caminho: "/comissao" },
  { rotulo: "Qualidade", icone: ClipboardCheck, caminho: "/qualidade" },
  { rotulo: "Bônus M10", icone: Wallet, caminho: "/bonus-m10" },
  { rotulo: "Boas Vindas", icone: MessageCircle, caminho: "/boas-vindas" },
  { rotulo: "Antecipar Inst.", icone: Workflow, caminho: "/antecipar-instalacao" },
  { rotulo: "Performance", icone: Gauge, caminho: "/performance" },
  { rotulo: "Controle TTs", icone: UserCheck, caminho: "/controle-tts" },
  { rotulo: "Presença", icone: UserCheck, caminho: "/presenca" },
  { rotulo: "Importações", icone: FolderUp, caminho: "/importacoes" },
  { rotulo: "Vertical", icone: Building2, caminho: "/vertical" },
  { rotulo: "Apoia", icone: BookOpen, caminho: "/apoia" },
  { rotulo: "Conhecimento IA", icone: BookOpen, caminho: "/conhecimento-ia" },
  { rotulo: "Informa", icone: MessageCircle, caminho: "/informa" },
  { rotulo: "Governança", icone: Shield, caminho: "/governanca" },
  { rotulo: "WhatsApp", icone: MessageCircle, caminho: "/whatsapp" },
  { rotulo: "Usuários", icone: UserCog, caminho: "/usuarios" },
];

function useTelas(slug: string) {
  const atual = usePathname();
  const inicio = `/t/${slug}`;
  return TELAS.map((tela) => {
    const href = `${inicio}${tela.caminho}`;
    // A visão geral só está ativa nela mesma; as demais, também nas subpáginas.
    const ativa = tela.caminho === "" ? atual === href : atual === href || atual.startsWith(`${href}/`);
    return { ...tela, href, ativa };
  });
}

/** Menu lateral da empresa (telas largas). */
export function NavegacaoDaEmpresa({ slug }: { slug: string }) {
  const telas = useTelas(slug);

  return (
    <nav aria-label="Módulos da empresa" className="flex flex-col gap-1">
      {telas.map(({ rotulo, icone: Icone, href, ativa }) => (
        <Link
          key={href}
          href={href}
          aria-current={ativa ? "page" : undefined}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
            ativa
              ? "bg-accent text-accent-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <Icone className="size-4" aria-hidden="true" />
          {rotulo}
        </Link>
      ))}
    </nav>
  );
}

/** As mesmas telas em uma faixa horizontal, para onde o menu lateral não cabe. */
export function NavegacaoCompacta({ slug }: { slug: string }) {
  const telas = useTelas(slug);

  return (
    <nav aria-label="Módulos da empresa" className="flex gap-1 overflow-x-auto px-4 py-2 sm:px-8">
      {telas.map(({ rotulo, icone: Icone, href, ativa }) => (
        <Link
          key={href}
          href={href}
          aria-current={ativa ? "page" : undefined}
          className={cn(
            "flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium whitespace-nowrap outline-none transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/40",
            ativa
              ? "bg-accent text-accent-foreground"
              : "text-muted-foreground hover:bg-muted hover:text-foreground",
          )}
        >
          <Icone className="size-4" aria-hidden="true" />
          {rotulo}
        </Link>
      ))}
    </nav>
  );
}
