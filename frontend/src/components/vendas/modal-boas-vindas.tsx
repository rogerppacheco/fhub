"use client";

import { useActionState, useEffect } from "react";

import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { enviarBoasVindas } from "@/lib/acoes-vendas";
import { ACAO_VENDA_INICIAL } from "@/lib/vendas-modelos";

type Props = { slug: string; aberto: boolean; onFechar: () => void };

const FORM_ID = "form-boas-vindas-vendas";

function ModalBoasVindasConteudo({ slug, onFechar }: Omit<Props, "aberto">) {
  const [estado, acao, pendente] = useActionState(enviarBoasVindas, ACAO_VENDA_INICIAL);

  useEffect(() => {
    if (estado.ok) onFechar();
  }, [estado.ok, onFechar]);

  return (
    <ModalPadrao
      aberto
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo="Boas-vindas (instalados)"
      subtitulo="Envia WhatsApp para clientes com venda instalada na data informada."
      rotuloAcao="Enviar"
      formId={FORM_ID}
      loading={pendente}
    >
      <form id={FORM_ID} action={acao} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Data de instalação</span>
          <Input type="date" name="data" required />
        </label>
        {estado.erro ? (
          <p role="alert" className="text-sm text-destructive">
            {estado.erro}
          </p>
        ) : null}
        {estado.ok ? (
          <p role="status" className="text-sm text-muted-foreground">
            {estado.detalhe}
          </p>
        ) : null}
      </form>
    </ModalPadrao>
  );
}

export function ModalBoasVindas({ slug, aberto, onFechar }: Props) {
  if (!aberto) return null;
  return <ModalBoasVindasConteudo key={slug} slug={slug} onFechar={onFechar} />;
}
