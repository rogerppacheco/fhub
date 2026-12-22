"use client";

import { useActionState, useEffect } from "react";

import { CLASSE_SELECT_FORM } from "@/components/auditoria/tabela-operacional";
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { duplicarVenda } from "@/lib/acoes-vendas";
import { ACAO_VENDA_INICIAL } from "@/lib/vendas-modelos";

type Props = {
  slug: string;
  vendaId: number;
  aberto: boolean;
  onFechar: () => void;
};

const FORM_ID = "form-reemissao-vendas";

function ModalReemissaoConteudo({
  slug,
  vendaId,
  onFechar,
}: Omit<Props, "aberto">) {
  const [estado, acao, pendente] = useActionState(duplicarVenda, ACAO_VENDA_INICIAL);

  useEffect(() => {
    if (estado.ok) onFechar();
  }, [estado.ok, onFechar]);

  return (
    <ModalPadrao
      aberto
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo={`Reemissão de venda #${vendaId}`}
      rotuloAcao="Confirmar reemissão"
      formId={FORM_ID}
      loading={pendente}
    >
      <form id={FORM_ID} action={acao} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id_venda" value={vendaId} />
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Nova O.S.</span>
          <Input name="ordem_servico" required placeholder="08907507 ou 4-212051254235" />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Data agendamento</span>
          <Input type="date" name="data_agendamento" required />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Turno</span>
          <select name="periodo_agendamento" required className={CLASSE_SELECT_FORM}>
            <option value="MANHA">Manhã</option>
            <option value="TARDE">Tarde</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Observação</span>
          <textarea
            name="observacoes"
            rows={2}
            className="rounded-md border border-input bg-card px-3 py-2 text-sm"
          />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="enviar_whatsapp" value="true" defaultChecked />
          Enviar WhatsApp ao vendedor
        </label>
        {estado.erro ? (
          <p role="alert" className="text-sm text-destructive">
            {estado.erro}
          </p>
        ) : null}
      </form>
    </ModalPadrao>
  );
}

export function ModalReemissao({ slug, vendaId, aberto, onFechar }: Props) {
  if (!aberto) return null;
  return (
    <ModalReemissaoConteudo
      key={`${slug}-${vendaId}`}
      slug={slug}
      vendaId={vendaId}
      onFechar={onFechar}
    />
  );
}
