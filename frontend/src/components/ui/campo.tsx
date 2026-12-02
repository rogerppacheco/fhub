import type { ComponentProps, ReactNode } from "react";

import { Label } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const CAIXA_DE_TEXTO =
  "w-full min-w-0 rounded-lg border border-input bg-card px-3.5 text-[15px] text-foreground shadow-xs transition-[border-color,box-shadow] outline-none placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/25 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-destructive/20";

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select className={cn(CAIXA_DE_TEXTO, "h-11", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return (
    <textarea className={cn(CAIXA_DE_TEXTO, "min-h-24 resize-y py-2.5", className)} {...props} />
  );
}

type CampoProps = {
  /** `id` do controle; a dica e o erro são ligados a ele por `aria-describedby`. */
  id: string;
  rotulo: string;
  opcional?: boolean;
  dica?: string;
  erro?: string;
  className?: string;
  children: ReactNode;
};

/** Rótulo, controle, dica e mensagem de erro de um campo de formulário. */
export function Campo({ id, rotulo, opcional, dica, erro, className, children }: CampoProps) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id}>
        {rotulo}
        {opcional ? <span className="font-normal text-muted-foreground"> (opcional)</span> : null}
      </Label>
      {children}
      {erro ? (
        <p id={`${id}-erro`} className="text-[13px] text-destructive">
          {erro}
        </p>
      ) : dica ? (
        <p id={`${id}-dica`} className="text-[13px] leading-5 text-muted-foreground">
          {dica}
        </p>
      ) : null}
    </div>
  );
}

/** Atributos de acessibilidade do controle de um `Campo`, conforme haja dica ou erro. */
export function atributosDoCampo(id: string, { dica, erro }: { dica?: string; erro?: string }) {
  return {
    id,
    "aria-invalid": erro ? (true as const) : undefined,
    "aria-describedby": erro ? `${id}-erro` : dica ? `${id}-dica` : undefined,
  };
}
