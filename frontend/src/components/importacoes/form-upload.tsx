"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  cancelarLogOsab,
  enviarImportacao,
  reverterLogOsab,
  type EstadoImportacao,
} from "@/lib/acoes-importacoes";

const INICIAL: EstadoImportacao = {};

export function FormUploadImportacao({
  slug,
  tipo,
  rotulo,
}: {
  slug: string;
  tipo: string;
  rotulo: string;
}) {
  const [est, acao, pend] = useActionState(enviarImportacao, INICIAL);
  return (
    <form action={acao} className="flex shrink-0 flex-col gap-2 rounded-lg border border-border bg-card p-3">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="tipo" value={tipo} />
      <p className="text-sm font-medium">Enviar arquivo — {rotulo}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Input name="arquivo" type="file" required className="max-w-sm" />
        {tipo === "osab" ? (
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <input type="checkbox" name="enviar_whatsapp" value="1" defaultChecked />
            Enviar WhatsApp ao concluir
          </label>
        ) : null}
        <Button type="submit" tamanho="pequeno" disabled={pend}>
          {pend ? "Enviando…" : "Importar"}
        </Button>
      </div>
      {est.erro ? <p className="text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="text-sm text-emerald-700">{est.detalhe ?? "OK"}</p> : null}
    </form>
  );
}

export function AcoesLogOsab({ slug, id }: { slug: string; id: string }) {
  const [estC, acaoC, pendC] = useActionState(cancelarLogOsab, INICIAL);
  const [estR, acaoR, pendR] = useActionState(reverterLogOsab, INICIAL);
  const [acaoAberta, setAcaoAberta] = useState<"cancelar" | "reverter" | null>(null);
  const formCancelar = `form-osab-cancelar-${id}`;
  const formReverter = `form-osab-reverter-${id}`;

  return (
    <div className="flex flex-wrap justify-end gap-1">
      <form id={formCancelar} action={acaoC} className="contents">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
      </form>
      <form id={formReverter} action={acaoR} className="contents">
        <input type="hidden" name="slug" value={slug} />
        <input type="hidden" name="id" value={id} />
      </form>
      <Button
        type="button"
        tamanho="pequeno"
        variante="contorno"
        disabled={pendC}
        onClick={() => setAcaoAberta("cancelar")}
      >
        Cancelar
      </Button>
      <Button
        type="button"
        tamanho="pequeno"
        variante="perigo"
        disabled={pendR}
        onClick={() => setAcaoAberta("reverter")}
      >
        Reverter
      </Button>
      {estC.erro || estR.erro ? (
        <p className="w-full text-sm text-destructive">{estC.erro || estR.erro}</p>
      ) : null}

      <ModalPadrao
        aberto={acaoAberta === "cancelar"}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendC) setAcaoAberta(null);
        }}
        titulo="Cancelar importação"
        rotuloAcao="Cancelar importação"
        varianteAcao="perigo"
        loading={pendC}
        formId={formCancelar}
      >
        <p className="text-sm leading-6 text-muted-foreground">
          O processamento deste arquivo OSAB será cancelado.
        </p>
      </ModalPadrao>
      <ModalPadrao
        aberto={acaoAberta === "reverter"}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendR) setAcaoAberta(null);
        }}
        titulo="Reverter importação"
        rotuloAcao="Reverter"
        varianteAcao="perigo"
        loading={pendR}
        formId={formReverter}
      >
        <p className="text-sm leading-6 text-muted-foreground">
          Os dados gravados por esta importação OSAB serão revertidos.
        </p>
      </ModalPadrao>
    </div>
  );
}
