"use client";

import { useActionState, useState } from "react";

import { CLASSE_SELECT_FORM } from "@/components/auditoria/tabela-operacional";
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { enviarSemSlot } from "@/lib/acoes-auditoria";
import { ACAO_INICIAL } from "@/lib/auditoria-modelos";

type Props = {
  slug: string;
  vendaId: number;
  uf?: string | null;
  telefone?: string | null;
  aberto: boolean;
  onFechar: () => void;
};

const FORM_ID = "form-sem-slot-auditoria";

function ModalSemSlotConteudo({
  slug,
  vendaId,
  uf,
  telefone,
  onFechar,
}: Omit<Props, "aberto">) {
  const [estado, acao, pendente] = useActionState(enviarSemSlot, ACAO_INICIAL);
  const [dataDesejada, setDataDesejada] = useState("");
  const [turno, setTurno] = useState("MANHA");

  return (
    <ModalPadrao
      aberto
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo="Sem SLOT — agenda disponível não atende"
      subtitulo="Envia print do PAP + data/turno desejados ao GC e destinos configurados. A venda precisa estar CADASTRADA."
      rotuloAcao="Enviar Sem SLOT"
      formId={FORM_ID}
      loading={pendente}
    >
      <form id={FORM_ID} action={acao} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={vendaId} />
        <input type="hidden" name="uf" value={(uf || "").toUpperCase()} />
        <input type="hidden" name="telefone_contato" value={telefone || ""} />

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Data desejada pelo cliente</span>
          <Input
            type="date"
            name="data_desejada_cliente"
            required
            value={dataDesejada}
            onChange={(e) => setDataDesejada(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Turno desejado</span>
          <select
            name="turno_desejado_cliente"
            value={turno}
            onChange={(e) => setTurno(e.target.value)}
            className={CLASSE_SELECT_FORM}
            required
          >
            <option value="MANHA">Manhã</option>
            <option value="TARDE">Tarde</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Print do PAP (JPG/PNG/WEBP ≤ 6 MB)</span>
          <Input type="file" name="imagem" accept="image/jpeg,image/png,image/webp" required />
        </label>

        {estado.erro ? (
          <p role="alert" className="text-sm text-destructive">
            {estado.erro}
          </p>
        ) : null}
        {estado.ok ? (
          <p role="status" className="text-sm text-muted-foreground">
            {estado.detalhe || "Enviado."}
          </p>
        ) : null}
      </form>
    </ModalPadrao>
  );
}

export function ModalSemSlot({ slug, vendaId, uf, telefone, aberto, onFechar }: Props) {
  if (!aberto) return null;
  return (
    <ModalSemSlotConteudo
      key={`${slug}-${vendaId}`}
      slug={slug}
      vendaId={vendaId}
      uf={uf}
      telefone={telefone}
      onFechar={onFechar}
    />
  );
}
