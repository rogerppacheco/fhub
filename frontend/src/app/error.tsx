"use client";

import { useEffect } from "react";

import { FhubLogo } from "@/components/fhub-logo";
import { Button } from "@/components/ui/button";

export default function Erro({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="flex flex-1 flex-col items-center justify-center bg-background px-6 py-16 text-center text-foreground">
      <FhubLogo className="h-8 w-auto" />
      <h1 className="mt-10 text-2xl font-semibold tracking-tight">Não foi possível carregar</h1>
      <p className="mt-2 max-w-sm text-[15px] leading-6 text-muted-foreground">
        Algo deu errado ao montar esta página. Tente novamente em instantes.
      </p>
      <Button className="mt-8" onClick={() => reset()}>
        Tentar novamente
      </Button>
    </main>
  );
}
