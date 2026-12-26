import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { BotaoColapsarSidebar } from "@/components/botao-colapsar-sidebar";
import { FhubLogo } from "@/components/fhub-logo";
import { MenuDoUsuario } from "@/components/menu-do-usuario";
import { SessionTimeoutGuard } from "@/components/session-timeout-guard";
import { BotaoTemaRapido } from "@/components/seletor-tema";
import { Skeleton } from "@/components/ui/skeleton";
import { papelDoUsuario } from "@/lib/modelos";
import { exigirSessao } from "@/lib/sessao";

async function MenuDaSessao({ permitirTrocaPendente }: { permitirTrocaPendente: boolean }) {
  const { usuario, empresas, impersonation } = await exigirSessao({ permitirTrocaPendente });
  const temBackoffice =
    !impersonation?.ativo &&
    (usuario.platform_role === "PLATFORM_ADMIN" ||
      usuario.platform_role === "PLATFORM_SUPPORT" ||
      usuario.global);
  return (
    <MenuDoUsuario
      nome={usuario.nome}
      email={usuario.email}
      papel={papelDoUsuario(usuario)}
      podeTrocarDeEmpresa={
        !impersonation?.ativo &&
        !usuario.obriga_troca_senha &&
        (usuario.global || empresas.length > 1)
      }
      podeAcessarPlataforma={temBackoffice}
    />
  );
}

type BarraSuperiorProps = {
  /** Conteúdo entre a marca e o menu do usuário (a empresa atual, por exemplo). */
  children?: ReactNode;
  /** A tela de troca de senha mostra a barra mesmo com a troca pendente. */
  permitirTrocaPendente?: boolean;
  /** Mostra o botão de recolher a sidebar (shell da empresa). */
  comToggleSidebar?: boolean;
};

/** Barra compacta e fixa com a marca e o menu do usuário. */
export function BarraSuperior({
  children,
  permitirTrocaPendente = false,
  comToggleSidebar = false,
}: BarraSuperiorProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card">
      <div className="flex h-[var(--topbar-height)] items-center gap-2 px-3 sm:px-4">
        {comToggleSidebar ? <BotaoColapsarSidebar /> : null}
        <Link
          href="/empresas"
          aria-label="Fhub — escolher empresa"
          className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
        >
          <FhubLogo className="h-6 w-auto" />
        </Link>
        <div className="flex min-w-0 flex-1 items-center">{children}</div>
        <SessionTimeoutGuard suspenderExpiracao={permitirTrocaPendente} />
        <BotaoTemaRapido />
        <Suspense fallback={<Skeleton className="size-7 rounded-full" />}>
          <MenuDaSessao permitirTrocaPendente={permitirTrocaPendente} />
        </Suspense>
      </div>
    </header>
  );
}
