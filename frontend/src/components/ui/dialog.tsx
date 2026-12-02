"use client";

import { X } from "lucide-react";
import { AlertDialog as Alerta, Dialog as Base } from "radix-ui";
import type { ComponentProps } from "react";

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
