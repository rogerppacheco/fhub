"use client";

import { useActionState, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";

import { CLASSE_SELECT_FORM } from "@/components/auditoria/tabela-operacional";
import { BarraFiltros } from "@/components/ui/barra-filtros";
import { Button } from "@/components/ui/button";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import {
  enviarAtrasadosCobranca,
  salvarFocoTratamento,
  sincronizarFaltantes,
  type EstadoAcaoQualidade,
} from "@/lib/acoes-qualidade";

const INICIAL: EstadoAcaoQualidade = {};

type Props = {
  slug: string;
  mes: string;
  aba: string;
  indicador?: string;
  segmento?: string;
  filas?: Record<string, number>;
};

export function BarraAcoesQualidade({
  slug,
  mes,
  aba,
  indicador = "FPD",
  segmento = "",
  filas = {},
}: Props) {
  const [estFoco, acaoFoco, pendFoco] = useActionState(salvarFocoTratamento, INICIAL);
  const [estSync, acaoSync, pendSync] = useActionState(sincronizarFaltantes, INICIAL);
  const [estMass, setEstMass] = useState<EstadoAcaoQualidade>(INICIAL);
  const [pendMass, startMass] = useTransition();
  const [modalAtrasadosAberto, setModalAtrasadosAberto] = useState(false);

  const chips = Object.entries(filas).filter(([, n]) => typeof n === "number");
  const filtrosAtivos = (indicador && indicador !== "FPD" ? 1 : 0) + (segmento ? 1 : 0);

  function confirmarEnvioAtrasados() {
    startMass(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("mes", mes);
      fd.set("fila", "tratamento");
      const res = await enviarAtrasadosCobranca(INICIAL, fd);
      setEstMass(res);
      setModalAtrasadosAberto(false);
      if (res.ok) {
        toast.success(res.detalhe || "Cobrança dos atrasados enviada.");
      } else if (res.erro) {
        toast.error(res.erro);
      }
    });
  }

  return (
    <div className="flex shrink-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <form action={acaoSync} className="flex items-end gap-2">
          <input type="hidden" name="slug" value={slug} />
          <input type="hidden" name="mes" value={mes} />
          <Button type="submit" tamanho="pequeno" variante="contorno" disabled={pendSync}>
            {pendSync ? "Sincronizando…" : "Sync faltantes"}
          </Button>
        </form>

        {aba === "envios" || aba === "tratamento" ? (
          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            disabled={pendMass}
            onClick={() => setModalAtrasadosAberto(true)}
          >
            {pendMass ? "Enviando…" : "Enviar atrasados"}
          </Button>
        ) : null}

        <Button asChild tamanho="pequeno" variante="contorno">
          <Link href={`/t/${slug}/qualidade/exportar?mes=${encodeURIComponent(mes)}`}>Excel</Link>
        </Button>
      </div>

      <BarraFiltros ativos={filtrosAtivos}>
        <form action={acaoFoco} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="slug" value={slug} />
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Indicador (foco)</span>
            <select name="indicador" defaultValue={indicador} className={`${CLASSE_SELECT_FORM} h-control-compact`}>
              <option value="FPD">FPD</option>
              <option value="SPD">SPD</option>
              <option value="TPD">TPD</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            <span className="text-muted-foreground">Segmento</span>
            <select name="segmento" defaultValue={segmento} className={`${CLASSE_SELECT_FORM} h-control-compact`}>
              <option value="">Todos</option>
              <option value="Varejo">Varejo</option>
              <option value="Empresarial">Empresarial</option>
            </select>
          </label>
          <Button type="submit" tamanho="pequeno" disabled={pendFoco}>
            {pendFoco ? "Salvando…" : "Salvar foco"}
          </Button>
        </form>
        {chips.length > 0 ? (
          <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
            {chips.map(([chave, n]) => (
              <span key={chave} className="rounded-md bg-muted px-2 py-0.5 text-muted-foreground">
                {chave.replaceAll("_", " ")}: <strong className="text-foreground">{n}</strong>
              </span>
            ))}
          </div>
        ) : null}
      </BarraFiltros>

      {[estFoco, estSync, estMass].map((est, i) =>
        est.erro ? (
          <p key={`e-${i}`} role="alert" className="text-sm text-destructive">
            {est.erro}
          </p>
        ) : est.ok ? (
          <p key={`o-${i}`} role="status" className="text-sm text-muted-foreground">
            {est.detalhe}
          </p>
        ) : null,
      )}

      <ModalConfirmacao
        aberto={modalAtrasadosAberto}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendMass) setModalAtrasadosAberto(false);
        }}
        titulo="Enviar cobrança dos atrasados"
        descricao={`Confirma disparar a cobrança dos clientes em atraso desta fila na competência ${mes}?`}
        rotuloConfirmar="Enviar cobrança"
        variante="perigo"
        loading={pendMass}
        onConfirmar={confirmarEnvioAtrasados}
      />
    </div>
  );
}
