"use client";

import { LoaderCircle, X } from "lucide-react";
import { Dialog as Base } from "radix-ui";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const FUNDO = "fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] dark:bg-black/65";

const LARGURA = {
  sm: "sm:w-[480px] sm:max-w-[480px]",
  md: "sm:w-[560px] sm:max-w-[560px]",
  lg: "sm:w-[640px] sm:max-w-[640px]",
} as const;

export type DrawerTamanho = keyof typeof LARGURA;

export type DrawerProps = {
  aberto: boolean;
  onAbertoChange: (aberto: boolean) => void;
  titulo: string;
  subtitulo?: string;
  children: ReactNode;
  tamanho?: DrawerTamanho;
  rotuloCancelar?: string;
  rotuloAcao?: string;
  onAcao?: () => void;
  formId?: string;
  loading?: boolean;
  acaoDesabilitada?: boolean;
  varianteAcao?: "primario" | "perigo";
  className?: string;
};

/**
 * Painel lateral (slide-over) à direita para formulários longos e detalhes.
 * ESC e clique no backdrop fecham. Em telas estreitas ocupa a largura útil.
 */
export function Drawer({
  aberto,
  onAbertoChange,
  titulo,
  subtitulo,
  children,
  tamanho = "md",
  rotuloCancelar = "Cancelar",
  rotuloAcao = "Salvar",
  onAcao,
  formId,
  loading = false,
  acaoDesabilitada = false,
  varianteAcao = "primario",
  className,
}: DrawerProps) {
  return (
    <Base.Root open={aberto} onOpenChange={onAbertoChange}>
      <Base.Portal>
        <Base.Overlay className={FUNDO} />
        <Base.Content
          className={cn(
            "fixed inset-y-0 right-0 z-50 flex h-dvh w-full max-w-full flex-col overflow-hidden border-l border-border bg-card text-foreground shadow-flutuante outline-none data-[state=open]:animate-deslizar-painel",
            LARGURA[tamanho],
            className,
          )}
        >
          <header className="flex shrink-0 items-start justify-between gap-3 border-b border-border px-4 py-3">
            <div className="min-w-0">
              <Base.Title className="text-sm font-semibold tracking-tight">{titulo}</Base.Title>
              {subtitulo ? (
                <Base.Description className="mt-0.5 text-xs leading-5 text-muted-foreground">
                  {subtitulo}
                </Base.Description>
              ) : (
                <Base.Description className="sr-only">{titulo}</Base.Description>
              )}
            </div>
            <Base.Close
              aria-label="Fechar"
              className="flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40"
            >
              <X className="size-4" aria-hidden="true" />
            </Base.Close>
          </header>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">{children}</div>

          <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-4 py-2.5">
            <Base.Close asChild>
              <Button type="button" variante="contorno" disabled={loading}>
                {rotuloCancelar}
              </Button>
            </Base.Close>
            <Button
              type={formId ? "submit" : "button"}
              form={formId}
              variante={varianteAcao}
              disabled={loading || acaoDesabilitada}
              onClick={formId ? undefined : onAcao}
            >
              {loading ? (
                <>
                  <LoaderCircle className="animate-spin" aria-hidden="true" />
                  Salvando…
                </>
              ) : (
                rotuloAcao
              )}
            </Button>
          </footer>
        </Base.Content>
      </Base.Portal>
    </Base.Root>
  );
}
