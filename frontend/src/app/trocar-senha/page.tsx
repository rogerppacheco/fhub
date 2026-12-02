import { KeyRound } from "lucide-react";
import type { Metadata } from "next";
import { Suspense } from "react";

import { BarraSuperior } from "@/components/barra-superior";
import { FormularioTrocaSenha } from "@/components/formulario-troca-senha";
import { Skeleton } from "@/components/ui/skeleton";
import { exigirSessao } from "@/lib/sessao";

export const metadata: Metadata = {
  title: "Nova senha",
};

async function Apresentacao() {
  const { usuario } = await exigirSessao({ permitirTrocaPendente: true });
  const primeiroNome = usuario.nome.split(" ")[0];

  return usuario.obriga_troca_senha ? (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Defina a sua senha</h1>
      <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
        Olá, {primeiroNome}. A senha que você recebeu é temporária: escolha uma nova para
        continuar.
      </p>
    </>
  ) : (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Alterar senha</h1>
      <p className="mt-2 text-[15px] leading-6 text-muted-foreground">
        Olá, {primeiroNome}. Escolha a nova senha da sua conta.
      </p>
    </>
  );
}

export default function PaginaDeTrocaDeSenha() {
  return (
    <>
      <BarraSuperior permitirTrocaPendente />
      <main className="flex flex-1 items-start justify-center px-6 py-12 sm:py-16">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-sm sm:p-9">
          <span className="mb-6 flex size-11 items-center justify-center rounded-xl bg-accent text-accent-foreground">
            <KeyRound className="size-5" aria-hidden="true" />
          </span>
          <div className="mb-8" aria-live="polite">
            <Suspense
              fallback={
                <div aria-busy="true">
                  <Skeleton className="h-8 w-52" />
                  <Skeleton className="mt-3 h-5 w-full" />
                  <Skeleton className="mt-2 h-5 w-2/3" />
                </div>
              }
            >
              <Apresentacao />
            </Suspense>
          </div>
          <FormularioTrocaSenha />
        </div>
      </main>
    </>
  );
}
