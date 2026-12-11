"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";

export function BotaoExcluir({
  slug,
  id,
  action,
  pendente = false,
  titulo = "Excluir registro",
  aviso = "Esta ação remove o registro desta empresa.",
  rotulo = "Excluir",
}: {
  slug: string;
  id: string | number;
  action: (formulario: FormData) => void;
  pendente?: boolean;
  titulo?: string;
  aviso?: string;
  rotulo?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const formId = `form-excluir-${id}`;

  return (
    <>
      <form id={formId} action={action} className="hidden">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={String(id)} />
      </form>
      <Button
        type="button"
        tamanho="pequeno"
        variante="contorno"
        disabled={pendente}
        onClick={() => setAberto(true)}
      >
        {rotulo}
      </Button>
      <ModalPadrao
        aberto={aberto}
        onAbertoChange={(proximo) => {
          if (!proximo && !pendente) setAberto(false);
        }}
        titulo={titulo}
        rotuloAcao={rotulo}
        varianteAcao="perigo"
        loading={pendente}
        formId={formId}
      >
        <p className="text-sm leading-6 text-muted-foreground">{aviso}</p>
      </ModalPadrao>
    </>
  );
}
