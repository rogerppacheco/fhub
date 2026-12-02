import { Building2 } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { BarraSuperior } from "@/components/barra-superior";
import { ListaDeEmpresas } from "@/components/lista-de-empresas";
import { Skeleton } from "@/components/ui/skeleton";
import { exigirSessao } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Escolher empresa",
};

async function Empresas() {
  const { usuario, empresas } = await exigirSessao();

  // Quem pertence a uma única empresa não tem o que escolher.
  if (!usuario.global && empresas.length === 1) {
    redirect(`/t/${empresas[0].slug}`);
  }

  if (empresas.length === 0) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center py-16 text-center">
        <span className="flex size-12 items-center justify-center rounded-xl bg-muted text-muted-foreground">
          <Building2 className="size-6" aria-hidden="true" />
        </span>
        <h1 className="mt-6 text-xl font-semibold tracking-tight">Nenhuma empresa disponível</h1>
        <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
          {usuario.global
            ? "Ainda não há empresas ativas cadastradas na plataforma."
            : "A sua empresa está inativa no Fhub. Fale com quem administra a conta para reativá-la."}
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Escolha a empresa</h1>
      <p className="mt-2 mb-8 text-[15px] leading-6 text-muted-foreground">
        {usuario.global
          ? "Você faz parte da Diretoria Fhub e pode operar em qualquer empresa ativa."
          : "Selecione a empresa em que você vai trabalhar agora."}
      </p>
      <ListaDeEmpresas empresas={empresas} />
    </>
  );
}

function Carregando() {
  return (
    <div aria-busy="true" aria-label="Carregando empresas">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="mt-3 mb-8 h-5 w-96 max-w-full" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((item) => (
          <Skeleton key={item} className="h-[90px] rounded-2xl" />
        ))}
      </div>
    </div>
  );
}

export default function PaginaDeEmpresas() {
  return (
    <>
      <BarraSuperior />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
        <Suspense fallback={<Carregando />}>
          <Empresas />
        </Suspense>
      </main>
    </>
  );
}
