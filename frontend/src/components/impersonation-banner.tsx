"use client";

import { LogOut, ShieldAlert } from "lucide-react";
import { useTransition } from "react";

import { Button } from "@/components/ui/button";
import { encerrarImpersonation } from "@/lib/acoes-platform";
import type { ImpersonationInfo } from "@/lib/modelos";

export function ImpersonationBanner({ info }: { info: ImpersonationInfo }) {
  const [pendente, iniciarTransicao] = useTransition();

  return (
    <div
      role="status"
      className="sticky top-0 z-50 flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/40 bg-amber-500 px-4 py-2 text-amber-950 shadow-sm"
    >
      <div className="flex min-w-0 items-center gap-2 text-sm font-medium">
        <ShieldAlert className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">
          Modo Acesso Assistido ativo em <strong>{info.empresa_nome}</strong>
          {info.papel ? ` (${info.papel})` : ""} — sessão temporária auditada (máx. 30 min).
        </span>
      </div>
      <Button
        type="button"
        variante="contorno"
        tamanho="pequeno"
        disabled={pendente}
        onClick={() => iniciarTransicao(() => void encerrarImpersonation())}
        className="border-amber-950/30 bg-card/95 text-foreground hover:bg-card dark:border-amber-200/30"
      >
        <LogOut className="size-3.5" aria-hidden="true" />
        {pendente ? "Encerrando..." : "Encerrar Acesso Assistido"}
      </Button>
    </div>
  );
}
