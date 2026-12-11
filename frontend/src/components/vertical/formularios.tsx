"use client";

import { useActionState, useState } from "react";

import { Button } from "@/components/ui/button";
import { ModalPadrao } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  criarCdoi,
  gerarLinkPrevenda,
  iniciarVtop,
  type EstadoVertical,
} from "@/lib/acoes-vertical";

const INICIAL: EstadoVertical = {};

export function FormNovaCdoi({ slug }: { slug: string }) {
  const [est, acao, pend] = useActionState(criarCdoi, INICIAL);
  return (
    <form action={acao} className="grid gap-2 rounded-lg border border-border bg-card p-3 sm:grid-cols-2">
      <input type="hidden" name="slug" value={slug} />
      <p className="sm:col-span-2 text-sm font-medium">Nova solicitação CDOI</p>
      <Input name="nome_condominio" placeholder="Nome do condomínio" required />
      <Input name="nome_sindico" placeholder="Nome do síndico" required />
      <Input name="contato_sindico" placeholder="Contato síndico" required />
      <Input name="cep" placeholder="CEP" required />
      <Input name="logradouro" placeholder="Logradouro" required />
      <Input name="numero" placeholder="Número" required />
      <Input name="bairro" placeholder="Bairro" required />
      <Input name="cidade" placeholder="Cidade" required />
      <Input name="uf" placeholder="UF" maxLength={2} required />
      <select
        name="infraestrutura_tipo"
        className="h-control-form rounded-md border border-input bg-card px-3 text-sm"
        defaultValue="FTTH"
      >
        <option value="FTTH">FTTH</option>
        <option value="HFC">HFC</option>
        <option value="OUTRO">Outro</option>
      </select>
      <Input name="observacoes" placeholder="Observações" className="sm:col-span-2" />
      <Button type="submit" disabled={pend} className="sm:col-span-2 sm:w-fit">
        {pend ? "Salvando…" : "Criar solicitação"}
      </Button>
      {est.erro ? <p className="sm:col-span-2 text-sm text-destructive">{est.erro}</p> : null}
      {est.ok ? <p className="sm:col-span-2 text-sm text-emerald-700">{est.detalhe}</p> : null}
    </form>
  );
}

export function AcoesCdoi({ slug, id }: { slug: string; id: string }) {
  const [estV, acaoV, pendV] = useActionState(iniciarVtop, INICIAL);
  const [estL, acaoL, pendL] = useActionState(gerarLinkPrevenda, INICIAL);
  const [acaoAberta, setAcaoAberta] = useState<"vtop" | "prevenda" | null>(null);
  const formVtop = `form-cdoi-vtop-${id}`;
  const formPrevenda = `form-cdoi-prevenda-${id}`;

  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex flex-wrap justify-end gap-1">
        <form id={formVtop} action={acaoV} className="contents">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="id" value={id} />
        </form>
        <form id={formPrevenda} action={acaoL} className="contents">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="id" value={id} />
        </form>
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          disabled={pendV}
          onClick={() => setAcaoAberta("vtop")}
        >
          VTOP
        </Button>
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          disabled={pendL}
          onClick={() => setAcaoAberta("prevenda")}
        >
          Pré-venda
        </Button>
      </div>
      {estV.erro || estL.erro ? (
        <p className="text-sm text-destructive">{estV.erro || estL.erro}</p>
      ) : null}
      {estL.link ? (
        <a href={estL.link} className="break-all text-xs underline" target="_blank" rel="noreferrer">
          {estL.link}
        </a>
      ) : null}

      <ModalPadrao
        aberto={acaoAberta === "vtop"}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendV) setAcaoAberta(null);
        }}
        titulo="Iniciar VTOP"
        rotuloAcao="Iniciar VTOP"
        loading={pendV}
        formId={formVtop}
      >
        <p className="text-sm leading-6 text-muted-foreground">
          A solicitação CDOI entra no fluxo VTOP.
        </p>
      </ModalPadrao>
      <ModalPadrao
        aberto={acaoAberta === "prevenda"}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendL) setAcaoAberta(null);
        }}
        titulo="Gerar link de pré-venda"
        rotuloAcao="Gerar link"
        loading={pendL}
        formId={formPrevenda}
      >
        <p className="text-sm leading-6 text-muted-foreground">
          O link de pré-venda desta solicitação CDOI será gerado.
        </p>
      </ModalPadrao>
    </div>
  );
}
