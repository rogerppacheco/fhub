"use client";

import { Monitor, Moon, Sun } from "lucide-react";
import { useSyncExternalStore } from "react";

import { useTema, type PreferenciaTema } from "@/components/tema-contexto";
import { cn } from "@/lib/utils";

const assinaturaVazia = () => () => {};
const ehCliente = () => true;
const ehServidor = () => false;

function useMontado() {
  return useSyncExternalStore(assinaturaVazia, ehCliente, ehServidor);
}

/**
 * Botão rápido (ícone) para alternar entre Claro e Escuro.
 * A visibilidade dos ícones é controlada por CSS (`dark:block` / `dark:hidden`),
 * garantindo resposta instantânea junto ao script inline do `<head>` e zero flicker.
 */
export function BotaoTemaRapido({ className }: { className?: string }) {
  const { resolvido, definirPreferencia } = useTema();
  const montado = useMontado();

  const rotulo = montado
    ? resolvido === "dark"
      ? "Mudar para tema claro"
      : "Mudar para tema escuro"
    : "Alternar tema";

  return (
    <button
      type="button"
      aria-label={rotulo}
      title={rotulo}
      onClick={() => definirPreferencia(resolvido === "dark" ? "light" : "dark")}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/40",
        className,
      )}
    >
      <Sun className="hidden size-4 dark:block" aria-hidden="true" />
      <Moon className="block size-4 dark:hidden" aria-hidden="true" />
    </button>
  );
}

const OPCOES: Array<{ valor: PreferenciaTema; rotulo: string; icone: typeof Monitor }> = [
  { valor: "system", rotulo: "Sistema", icone: Monitor },
  { valor: "light", rotulo: "Claro", icone: Sun },
  { valor: "dark", rotulo: "Escuro", icone: Moon },
];

/** Seletor explícito de 3 modos (Sistema / Claro / Escuro) para o menu do usuário. */
export function SeletorTemaSegmentado() {
  const { preferencia, definirPreferencia } = useTema();
  const montado = useMontado();

  return (
    <div className="px-2.5 py-1.5">
      <p className="mb-1.5 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">
        Aparência
      </p>
      <div
        role="radiogroup"
        aria-label="Selecionar tema"
        className="grid grid-cols-3 gap-1 rounded-lg bg-muted p-0.5"
      >
        {OPCOES.map(({ valor, rotulo, icone: Icone }) => {
          const ativo = montado && preferencia === valor;
          return (
            <button
              key={valor}
              type="button"
              role="radio"
              aria-checked={ativo}
              onClick={() => definirPreferencia(valor)}
              className={cn(
                "flex items-center justify-center gap-1 rounded-md px-2 py-1 text-xs font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50",
                ativo
                  ? "bg-card text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icone className="size-3.5 shrink-0" aria-hidden="true" />
              <span>{rotulo}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
