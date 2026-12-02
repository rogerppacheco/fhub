import { Slot } from "radix-ui";
import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const estilosDoBotao = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow,transform] outline-none select-none focus-visible:ring-[3px] focus-visible:ring-ring/40 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variante: {
        primario:
          "bg-primary text-primary-foreground shadow-sm shadow-primary/25 hover:bg-primary-hover",
        contorno:
          "border border-border bg-card text-foreground shadow-xs hover:bg-muted",
        discreto: "text-foreground hover:bg-muted",
        perigo:
          "bg-destructive text-destructive-foreground shadow-sm shadow-destructive/25 hover:bg-destructive/90",
      },
      tamanho: {
        padrao: "h-10 px-4",
        pequeno: "h-8 px-3 text-[13px]",
        grande: "h-11 px-5 text-[15px]",
        icone: "size-9",
      },
    },
    defaultVariants: { variante: "primario", tamanho: "padrao" },
  },
);

type BotaoProps = ComponentProps<"button"> &
  VariantProps<typeof estilosDoBotao> & {
    /** Aplica o estilo do botão ao filho (um `<Link>`, por exemplo). */
    asChild?: boolean;
  };

export function Button({ className, variante, tamanho, asChild = false, ...props }: BotaoProps) {
  const Componente = asChild ? Slot.Root : "button";
  return (
    <Componente className={cn(estilosDoBotao({ variante, tamanho }), className)} {...props} />
  );
}
