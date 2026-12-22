"use client";

import { useActionState, useEffect, useState } from "react";

import { CLASSE_SELECT_FORM } from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { iniciarLigacaoComOpcoes } from "@/lib/acoes-auditoria";
import { ACAO_INICIAL } from "@/lib/auditoria-modelos";

type Opcoes = {
  voice_provider?: string;
  sonax_ramais?: Array<number | string>;
  zenvia_source_numbers?: string[];
};

type Props = {
  slug: string;
  vendaId: number;
  telefone1?: string | null;
  telefone2?: string | null;
  aberto: boolean;
  onFechar: () => void;
};

const FORM_ID = "form-ligar-auditoria";

function ModalLigarConteudo({
  slug,
  vendaId,
  telefone1,
  telefone2,
  onFechar,
}: Omit<Props, "aberto">) {
  const [estado, acao, pendente] = useActionState(iniciarLigacaoComOpcoes, ACAO_INICIAL);
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null);
  const [destino, setDestino] = useState(telefone1 || "");

  useEffect(() => {
    let cancelado = false;
    fetch(`/t/${slug}/auditoria/opcoes-ligacao`)
      .then((r) => r.json())
      .then((dados: Opcoes) => {
        if (!cancelado) setOpcoes(dados);
      })
      .catch(() => {
        if (!cancelado) setOpcoes({});
      });
    return () => {
      cancelado = true;
    };
  }, [slug]);

  const provider = (opcoes?.voice_provider || "sonax").toLowerCase();
  const ramais = opcoes?.sonax_ramais || [];

  return (
    <ModalPadrao
      aberto
      onAbertoChange={(proximo) => {
        if (!proximo) onFechar();
      }}
      titulo="Ligar e gravar"
      subtitulo={`Provedor: ${provider.toUpperCase()}`}
      rotuloAcao="Iniciar ligação"
      formId={FORM_ID}
      loading={pendente}
    >
      <form id={FORM_ID} action={acao} className="flex flex-col gap-3">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="venda_id" value={vendaId} />

        <div className="flex flex-wrap gap-1.5">
          {telefone1 ? (
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              onClick={() => setDestino(telefone1)}
            >
              Tel 1: {telefone1}
            </Button>
          ) : null}
          {telefone2 ? (
            <Button
              type="button"
              tamanho="pequeno"
              variante="contorno"
              onClick={() => setDestino(telefone2)}
            >
              Tel 2: {telefone2}
            </Button>
          ) : null}
        </div>

        <label className="flex flex-col gap-1 text-sm">
          <span className="text-muted-foreground">Destino</span>
          <Input
            name="destino"
            value={destino}
            onChange={(e) => setDestino(e.target.value)}
            required
          />
        </label>

        {provider === "sonax" && ramais.length > 0 ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Ramal Sonax</span>
            <select name="ramal" className={CLASSE_SELECT_FORM} required>
              {ramais.map((r) => (
                <option key={String(r)} value={String(r)}>
                  {String(r)}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        {provider === "zenvia" ? (
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Número origem (Zenvia)</span>
            <Input name="numero_origem" placeholder="Opcional" />
          </label>
        ) : null}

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

export function ModalLigar({
  slug,
  vendaId,
  telefone1,
  telefone2,
  aberto,
  onFechar,
}: Props) {
  if (!aberto) return null;
  return (
    <ModalLigarConteudo
      key={`${slug}-${vendaId}`}
      slug={slug}
      vendaId={vendaId}
      telefone1={telefone1}
      telefone2={telefone2}
      onFechar={onFechar}
    />
  );
}
