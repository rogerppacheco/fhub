"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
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
    <form action={acao} className="grid gap-3 rounded-2xl border border-border bg-card p-4 sm:grid-cols-2">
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
        className="h-10 rounded-lg border border-border bg-background px-3 text-sm"
        defaultValue="FTTH"
      >
        <option value="FTTH">FTTH</option>
        <option value="HFC">HFC</option>
        <option value="OUTRO">Outro</option>
      </select>
      <Input name="observacoes" placeholder="Observações" className="sm:col-span-2" />
      <Button type="submit" disabled={pend} className="sm:col-span-2">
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
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        <form action={acaoV}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="id" value={id} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendV}>
            VTOP
          </Button>
        </form>
        <form action={acaoL}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="id" value={id} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendL}>
            Pré-venda
          </Button>
        </form>
      </div>
      {estV.erro || estL.erro ? (
        <p className="text-sm text-destructive">{estV.erro || estL.erro}</p>
      ) : null}
      {estL.link ? (
        <a href={estL.link} className="break-all text-xs underline" target="_blank" rel="noreferrer">
          {estL.link}
        </a>
      ) : null}
    </div>
  );
}
