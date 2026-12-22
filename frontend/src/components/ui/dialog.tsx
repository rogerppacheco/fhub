"use client";

import { LoaderCircle, X } from "lucide-react";
import { AlertDialog as Alerta, Dialog as Base } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const FUNDO = "fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px]";

// Centralizado por margem automática, sem transformações: a animação de entrada
// usa `transform` e não pode disputar a propriedade com o posicionamento.
const CAIXA =
  "fixed inset-0 z-50 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] flex-col overflow-y-auto rounded-2xl border border-border bg-card p-6 text-foreground shadow-2xl shadow-black/20 outline-none data-[state=open]:animate-surgir";

export const Dialog = Base.Root;
export const DialogClose = Base.Close;

export function DialogContent({
  className,
  children,
  ...props
}: ComponentProps<typeof Base.Content>) {
  return (
    <Base.Portal>
      <Base.Overlay className={FUNDO} />
      <Base.Content className={cn(CAIXA, "max-w-lg", className)} {...props}>
        {children}
        <Base.Close
          aria-label="Fechar"
          className="absolute top-4 right-4 flex size-8 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40"
        >
          <X className="size-4" aria-hidden="true" />
        </Base.Close>
      </Base.Content>
    </Base.Portal>
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof Base.Title>) {
  return (
    <Base.Title className={cn("pr-8 text-lg font-semibold tracking-tight", className)} {...props} />
  );
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof Base.Description>) {
  return (
    <Base.Description
      className={cn("mt-1.5 text-sm leading-6 text-muted-foreground", className)}
      {...props}
    />
  );
}

/** Confirmação de ação que não tem volta: não fecha ao clicar fora. */
export const AlertDialog = Alerta.Root;
export const AlertDialogCancel = Alerta.Cancel;

export function AlertDialogContent({
  className,
  ...props
}: ComponentProps<typeof Alerta.Content>) {
  return (
    <Alerta.Portal>
      <Alerta.Overlay className={FUNDO} />
      <Alerta.Content className={cn(CAIXA, "max-w-md", className)} {...props} />
    </Alerta.Portal>
  );
}

export function AlertDialogTitle({ className, ...props }: ComponentProps<typeof Alerta.Title>) {
  return (
    <Alerta.Title className={cn("text-lg font-semibold tracking-tight", className)} {...props} />
  );
}

export function AlertDialogDescription({
  className,
  ...props
}: ComponentProps<typeof Alerta.Description>) {
  return (
    <Alerta.Description
      className={cn("mt-1.5 text-sm leading-6 text-muted-foreground", className)}
      {...props}
    />
  );
}

const FUNDO_PADRAO = "fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] dark:bg-black/65";

export type ModalPadraoProps = {
  aberto: boolean;
  onAbertoChange: (aberto: boolean) => void;
  titulo: string;
  subtitulo?: string;
  children: ReactNode;
  rotuloCancelar?: string;
  rotuloAcao?: string;
  onAcao?: () => void;
  /** Liga o botão primário a um `<form id>`. */
  formId?: string;
  loading?: boolean;
  acaoDesabilitada?: boolean;
  varianteAcao?: "primario" | "perigo";
  className?: string;
};

/**
 * Modal padronizado: header fixo, body com rolagem interna e footer fixo.
 * ESC e clique no backdrop fecham (comportamento padrão do Radix Dialog).
 */
export function ModalPadrao({
  aberto,
  onAbertoChange,
  titulo,
  subtitulo,
  children,
  rotuloCancelar = "Cancelar",
  rotuloAcao = "Salvar",
  onAcao,
  formId,
  loading = false,
  acaoDesabilitada = false,
  varianteAcao = "primario",
  className,
}: ModalPadraoProps) {
  return (
    <Base.Root open={aberto} onOpenChange={onAbertoChange}>
      <Base.Portal>
        <Base.Overlay className={FUNDO_PADRAO} />
        <Base.Content
          className={cn(
            "fixed inset-0 z-50 m-auto flex h-fit max-h-[85vh] w-[calc(100%-2rem)] max-w-lg flex-col overflow-hidden rounded-lg border border-border bg-card text-foreground shadow-flutuante outline-none data-[state=open]:animate-surgir",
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
