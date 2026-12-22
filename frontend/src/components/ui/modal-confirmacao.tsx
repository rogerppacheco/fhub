"use client";

import type { ReactNode } from "react";

import { ModalPadrao } from "@/components/ui/dialog";

type Props = {
  aberto: boolean;
  onAbertoChange: (aberto: boolean) => void;
  titulo: string;
  descricao: ReactNode;
  rotuloConfirmar?: string;
  rotuloCancelar?: string;
  variante?: "primario" | "perigo";
  loading?: boolean;
  /** Dispara callback direto no clique do botão confirmar. */
  onConfirmar?: () => void;
  /** Ou submete um `<form id>` renderizado como `children` (ex.: Server Action). */
  formId?: string;
  children?: ReactNode;
};

/**
 * Modal de confirmação reutilizável sobre `ModalPadrao` (Radix UI),
 * substituindo `window.confirm()` com suporte a Escape, loading e variante destrutiva.
 */
export function ModalConfirmacao({
  aberto,
  onAbertoChange,
  titulo,
  descricao,
  rotuloConfirmar = "Confirmar",
  rotuloCancelar = "Cancelar",
  variante = "primario",
  loading = false,
  onConfirmar,
  formId,
  children,
}: Props) {
  if (!aberto) return null;

  return (
    <ModalPadrao
      aberto
      onAbertoChange={onAbertoChange}
      titulo={titulo}
      rotuloCancelar={rotuloCancelar}
      rotuloAcao={rotuloConfirmar}
      varianteAcao={variante}
      loading={loading}
      formId={formId}
      onAcao={formId ? undefined : onConfirmar}
      className="max-w-md"
    >
      <div className="text-sm leading-6 text-muted-foreground">{descricao}</div>
      {children}
    </ModalPadrao>
  );
}
