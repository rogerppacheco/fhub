"use client";

import { AlertTriangle, RotateCcw } from "lucide-react";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";

export default function ErroPlataforma({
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
    <div
      role="alert"
      className="flex min-h-[50vh] flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-12 text-center text-card-foreground"
    >
      <span className="flex size-11 items-center justify-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle className="size-5" aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-lg font-semibold tracking-tight">
        Erro ao carregar o Backoffice SaaS
      </h1>
      <p className="mt-1.5 max-w-md text-sm text-muted-foreground">
        Algo falhou ao montar esta seção da plataforma. Tente novamente ou escolha outra área no
        menu lateral.
      </p>
      <Button className="mt-6" onClick={() => reset()}>
        <RotateCcw className="size-4" aria-hidden="true" />
        Tentar novamente
      </Button>
    </div>
  );
}
