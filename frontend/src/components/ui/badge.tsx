import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

const estilosDoSelo = cva(
  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap",
  {
    variants: {
      tom: {
        neutro: "bg-muted text-muted-foreground",
        positivo: "bg-success/12 text-success",
        alerta: "bg-warning/14 text-warning",
        negativo: "bg-destructive/12 text-destructive",
        marca: "bg-accent text-accent-foreground",
      },
    },
    defaultVariants: { tom: "neutro" },
  },
);

export type TomDoSelo = NonNullable<VariantProps<typeof estilosDoSelo>["tom"]>;

export function Badge({
  className,
  tom,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof estilosDoSelo>) {
  return <span className={cn(estilosDoSelo({ tom }), className)} {...props} />;
}
