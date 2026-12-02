import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

/** Bloco de carregamento. É decorativo: quem informa o carregamento é o contêiner. */
export function Skeleton({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      className={cn("animate-pulse rounded-lg bg-muted", className)}
      {...props}
    />
  );
}
