import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import { FhubLogo } from "@/components/fhub-logo";
import { MenuDoUsuario } from "@/components/menu-do-usuario";
import { Skeleton } from "@/components/ui/skeleton";
import { papelDoUsuario } from "@/lib/modelos";
import { exigirSessao } from "@/lib/sessao";

async function MenuDaSessao({ permitirTrocaPendente }: { permitirTrocaPendente: boolean }) {
  const { usuario, empresas } = await exigirSessao({ permitirTrocaPendente });
  return (
    <MenuDoUsuario
      nome={usuario.nome}
      email={usuario.email}
      papel={papelDoUsuario(usuario)}
      podeTrocarDeEmpresa={!usuario.obriga_troca_senha && (usuario.global || empresas.length > 1)}
    />
  );
}

type BarraSuperiorProps = {
  /** Conteúdo entre a marca e o menu do usuário (a empresa atual, por exemplo). */
  children?: ReactNode;
  /** A tela de troca de senha mostra a barra mesmo com a troca pendente. */
  permitirTrocaPendente?: boolean;
};

/** Barra com a marca e o menu do usuário, comum às telas internas. */
export function BarraSuperior({ children, permitirTrocaPendente = false }: BarraSuperiorProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-card/85 backdrop-blur-md">
      <div className="flex h-16 items-center gap-4 px-4 sm:px-6">
        <Link
          href="/empresas"
          aria-label="Fhub — escolher empresa"
          className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
        >
          <FhubLogo className="h-7 w-auto" />
        </Link>
        <div className="flex min-w-0 flex-1 items-center">{children}</div>
        <Suspense fallback={<Skeleton className="size-8 rounded-full" />}>
          <MenuDaSessao permitirTrocaPendente={permitirTrocaPendente} />
        </Suspense>
      </div>
    </header>
  );
}
