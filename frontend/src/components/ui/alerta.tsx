import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";

/** Mensagem de erro de uma ação ou de um formulário, anunciada a leitores de tela. */
export function Alerta({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="flex items-start gap-2.5 rounded-lg border border-destructive/25 bg-destructive/8 px-3.5 py-3 text-sm text-destructive"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {children}
    </p>
  );
}
