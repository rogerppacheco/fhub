"use client";

import { ChevronDown, FileSpreadsheet, RefreshCw, Send } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FaixaKpis, type ItemKpi } from "@/components/ui/faixa-kpis";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import {
  enviarAtrasadosCobranca,
  salvarFocoTratamento,
  sincronizarFaltantes,
  type EstadoAcaoQualidade,
} from "@/lib/acoes-qualidade";

const INICIAL: EstadoAcaoQualidade = {};

const CLASSE_SELECT_COMPACTO =
  "h-control-compact rounded-md border border-input bg-card px-2 text-xs text-foreground outline-none focus-visible:border-ring focus-visible:ring-[2px] focus-visible:ring-ring/25";

type PropsMenu = {
  slug: string;
  mes: string;
  aba: string;
};

/** Menu de ações secundárias no cabeçalho de Qualidade (DropdownMenu + ModalConfirmacao). */
export function MenuAcoesQualidade({ slug, mes, aba }: PropsMenu) {
  const [pendSync, startSync] = useTransition();
  const [pendMass, startMass] = useTransition();
  const [modalAtrasadosAberto, setModalAtrasadosAberto] = useState(false);

  function executarSync() {
    startSync(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("mes", mes);
      const res = await sincronizarFaltantes(INICIAL, fd);
      if (res.ok) toast.success(res.detalhe || "Faltantes sincronizados.");
      else if (res.erro) toast.error(res.erro);
    });
  }

  function confirmarEnvioAtrasados() {
    startMass(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("mes", mes);
      fd.set("fila", "tratamento");
      const res = await enviarAtrasadosCobranca(INICIAL, fd);
      setModalAtrasadosAberto(false);
      if (res.ok) toast.success(res.detalhe || "Cobrança dos atrasados enviada.");
      else if (res.erro) toast.error(res.erro);
    });
  }

  const ocupado = pendSync || pendMass;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" tamanho="pequeno" variante="contorno" disabled={ocupado}>
            {pendSync ? "Sincronizando…" : pendMass ? "Enviando…" : "Ações"}
            <ChevronDown className="size-3.5" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={executarSync} disabled={pendSync}>
            <RefreshCw aria-hidden="true" />
            Sync faltantes
          </DropdownMenuItem>
          {aba === "envios" || aba === "tratamento" ? (
            <DropdownMenuItem onSelect={() => setModalAtrasadosAberto(true)} disabled={pendMass}>
              <Send aria-hidden="true" />
              Enviar cobrança atrasados…
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              window.open(`/t/${slug}/qualidade/exportar?mes=${encodeURIComponent(mes)}`, "_blank");
            }}
          >
            <FileSpreadsheet aria-hidden="true" />
            Exportar Excel
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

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
    </>
  );
}

type PropsFoco = {
  slug: string;
  indicador?: string;
  segmento?: string;
  kpis?: ItemKpi[];
};

/** Faixa compacta de 1 linha com filtro de foco (1 CTA primário) + KPIs tipados em PT-BR. */
export function BarraAcoesQualidade({
  slug,
  indicador = "FPD",
  segmento = "",
  kpis = [],
}: PropsFoco) {
  const [, acaoFoco, pendFoco] = useActionState(
    async (prev: EstadoAcaoQualidade, fd: FormData) => {
      const res = await salvarFocoTratamento(prev, fd);
      if (res.ok) toast.success(res.detalhe || "Foco de tratamento salvo.");
      else if (res.erro) toast.error(res.erro);
      return res;
    },
    INICIAL,
  );

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
      <form action={acaoFoco} className="flex flex-wrap items-center gap-1.5">
        <input type="hidden" name="slug" value={slug} />
        <label className="sr-only" htmlFor="qualidade-indicador">
          Indicador (foco)
        </label>
        <select
          id="qualidade-indicador"
          name="indicador"
          aria-label="Indicador de foco"
          defaultValue={indicador}
          className={CLASSE_SELECT_COMPACTO}
        >
          <option value="FPD">Foco: FPD</option>
          <option value="SPD">Foco: SPD</option>
          <option value="TPD">Foco: TPD</option>
        </select>

        <label className="sr-only" htmlFor="qualidade-segmento">
          Segmento
        </label>
        <select
          id="qualidade-segmento"
          name="segmento"
          aria-label="Segmento"
          defaultValue={segmento}
          className={CLASSE_SELECT_COMPACTO}
        >
          <option value="">Segmento: Todos</option>
          <option value="Varejo">Varejo</option>
          <option value="Empresarial">Empresarial</option>
        </select>

        <Button type="submit" tamanho="pequeno" disabled={pendFoco}>
          {pendFoco ? "Salvando…" : "Salvar foco"}
        </Button>
      </form>

      <FaixaKpis itens={kpis} />
    </div>
  );
}
