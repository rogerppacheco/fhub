import type { Metadata } from "next";
import Link from "next/link";

import { FhubLogo } from "@/components/fhub-logo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Página não encontrada",
};

export default function NaoEncontrada() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
      <FhubLogo className="h-8 w-auto" />
      <p className="mt-10 text-sm font-medium text-accent-foreground">Erro 404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">Página não encontrada</h1>
      <p className="mt-2 max-w-sm text-[15px] leading-6 text-muted-foreground">
        O endereço não existe ou você não tem acesso a esta empresa.
      </p>
      <Button asChild className="mt-8">
        <Link href="/empresas">Ir para as minhas empresas</Link>
      </Button>
    </main>
  );
}
