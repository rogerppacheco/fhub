"use client";

import { useActionState, useState } from "react";

import { PapOnlineAuditoria } from "@/components/auditoria/pap-online";
import { Button } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import {
  assertivaMatchLote,
  dispararTemplatesMassa,
  salvarConfigDisparoFunil,
  type EstadoAcaoFunil,
} from "@/lib/acoes-funil";
import type { AbaFunil } from "@/lib/funil-modelos";
import { tipoPapDaAba } from "@/lib/funil-modelos";

const INICIAL: EstadoAcaoFunil = {};
const FORM_CONFIG = "form-config-disparo-funil";

type Props = {
  slug: string;
  aba: AbaFunil;
  selecionados?: number[];
};

export function BarraAcoesFunil({ slug, aba, selecionados = [] }: Props) {
  const [configAberto, setConfigAberto] = useState(false);
  const [estDisp, acaoDisp, pendDisp] = useActionState(dispararTemplatesMassa, INICIAL);
  const [estCfg, acaoCfg, pendCfg] = useActionState(salvarConfigDisparoFunil, INICIAL);
  const [estMatch, acaoMatch, pendMatch] = useActionState(assertivaMatchLote, INICIAL);
  const tipo = tipoPapDaAba(aba) || aba.toUpperCase();

  function exportar() {
    const params = new URLSearchParams({ tipo: "pedidos" });
    if (tipoPapDaAba(aba)) params.set("tipo_venda", tipoPapDaAba(aba)!);
    window.open(`/t/${slug}/funil/exportar?${params}`, "_blank");
  }

  return (
    <div className="flex shrink-0 flex-col gap-2">
      <PapOnlineAuditoria slug={slug} />

      <div className="flex flex-wrap items-center gap-1.5">
        <form action={acaoDisp}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="aba" value={tipo} />
          <input type="hidden" name="modo" value="FILTROS" />
          <Button type="submit" tamanho="pequeno" disabled={pendDisp}>
            {pendDisp ? "Enviando…" : "Enviar filtrados"}
          </Button>
        </form>
        <form action={acaoDisp}>
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="aba" value={tipo} />
          <input type="hidden" name="modo" value="IDS" />
          <input type="hidden" name="ids" value={selecionados.join(",")} />
          <Button
            type="submit"
            tamanho="pequeno"
            variante="contorno"
            disabled={pendDisp || selecionados.length === 0}
          >
            Selecionados ({selecionados.length})
          </Button>
        </form>
        {aba === "interesse" ? (
          <form action={acaoMatch}>
            <input type="hidden" name="slug" value={slug} />
            <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendMatch}>
              {pendMatch ? "Match…" : "Match Assertiva"}
            </Button>
          </form>
        ) : null}
        <Button type="button" tamanho="pequeno" variante="contorno" onClick={exportar}>
          Excel filtrado
        </Button>
        <Button
          type="button"
          tamanho="pequeno"
          variante="contorno"
          onClick={() => setConfigAberto(true)}
        >
          Config disparo
        </Button>
      </div>

      {estDisp.erro || estCfg.erro || estMatch.erro ? (
        <p role="alert" className="text-sm text-destructive">
          {estDisp.erro || estCfg.erro || estMatch.erro}
        </p>
      ) : null}
      {estDisp.ok || estCfg.ok || estMatch.ok ? (
        <p role="status" className="text-sm text-muted-foreground">
          {estDisp.detalhe || estCfg.detalhe || estMatch.detalhe || "OK"}
        </p>
      ) : null}

      <Drawer
        aberto={configAberto}
        onAbertoChange={setConfigAberto}
        titulo="Config disparo"
        tamanho="md"
        rotuloAcao="Salvar config"
        formId={FORM_CONFIG}
        loading={pendCfg}
      >
        <form id={FORM_CONFIG} action={acaoCfg} className="grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="aba" value={tipo} />
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" name="ativo" defaultChecked />
            Autoenvio ativo nesta aba
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Limite diário</span>
            <Input name="limite_diario" type="number" defaultValue={200} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="text-muted-foreground">Por ciclo</span>
            <Input name="limite_por_ciclo" type="number" defaultValue={40} />
          </label>
          <label className="flex flex-col gap-1 text-sm sm:col-span-2">
            <span className="text-muted-foreground">Janela (início–fim)</span>
            <div className="flex gap-2">
              <Input name="hora_inicio" defaultValue="08:00" />
              <Input name="hora_fim" defaultValue="20:00" />
            </div>
          </label>
        </form>
      </Drawer>
    </div>
  );
}
