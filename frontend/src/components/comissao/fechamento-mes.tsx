"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";

import { BadgeStatus } from "@/components/auditoria/tabela-operacional";
import { Button } from "@/components/ui/button";
import { ModalConfirmacao } from "@/components/ui/modal-confirmacao";
import { fecharPagamentoMes, reabrirPagamentoMes } from "@/lib/acoes-comissao";
import type { EstadoAcaoComissao } from "@/lib/comissao-modelos";

const INICIAL: EstadoAcaoComissao = {};

type Props = {
  slug: string;
  mes: number;
  ano: number;
  status: "Fechado" | "Aberto";
  totalLiquido: number;
};

export function FechamentoMesComissao({ slug, mes, ano, status, totalLiquido }: Props) {
  const [confirmando, setConfirmando] = useState<"fechar" | "reabrir" | null>(null);
  const [est, setEst] = useState<EstadoAcaoComissao>(INICIAL);
  const [pendente, startTransition] = useTransition();
  const fechado = status === "Fechado";

  const valorFormatado = totalLiquido.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL",
  });
  const competencia = `${String(mes).padStart(2, "0")}/${ano}`;

  function executarConfirmacao() {
    const modo = confirmando;
    if (!modo) return;
    startTransition(async () => {
      const fd = new FormData();
      fd.set("slug", slug);
      fd.set("ano", String(ano));
      fd.set("mes", String(mes));
      if (modo === "fechar") {
        fd.set("total_pago", String(totalLiquido));
      }
      const res =
        modo === "reabrir"
          ? await reabrirPagamentoMes(INICIAL, fd)
          : await fecharPagamentoMes(INICIAL, fd);
      setEst(res);
      setConfirmando(null);
      if (res.ok) {
        toast.success(
          res.detalhe ||
            (modo === "reabrir"
              ? `Mês ${competencia} reaberto.`
              : `Pagamento de ${competencia} fechado.`),
        );
      } else if (res.erro) {
        toast.error(res.erro);
      }
    });
  }

  return (
    <div className="flex shrink-0 flex-col gap-2 rounded-lg border border-border bg-card px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <BadgeStatus tom={fechado ? "positivo" : "alerta"}>
          {fechado ? "Mês fechado e pago" : "Mês aberto"}
        </BadgeStatus>
        <span className="text-muted-foreground">
          Total líquido equipe: {valorFormatado}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        {fechado ? (
          <Button
            type="button"
            tamanho="pequeno"
            variante="contorno"
            disabled={pendente}
            onClick={() => setConfirmando("reabrir")}
          >
            {pendente ? "Reabrindo…" : "Reabrir mês"}
          </Button>
        ) : (
          <Button
            type="button"
            tamanho="pequeno"
            disabled={pendente}
            onClick={() => setConfirmando("fechar")}
          >
            {pendente ? "Fechando…" : "Fechar pagamento"}
          </Button>
        )}
      </div>
      {est.erro ? (
        <p role="alert" className="basis-full text-sm text-destructive">
          {est.erro}
        </p>
      ) : null}
      {est.ok ? (
        <p role="status" className="basis-full text-sm text-muted-foreground">
          {est.detalhe}
        </p>
      ) : null}

      <ModalConfirmacao
        aberto={confirmando !== null}
        onAbertoChange={(aberto) => {
          if (!aberto && !pendente) setConfirmando(null);
        }}
        titulo={confirmando === "reabrir" ? "Reabrir mês" : "Fechar pagamento do mês"}
        descricao={
          confirmando === "reabrir"
            ? `Confirma reabrir a competência ${competencia}? Os lançamentos voltarão a ficar editáveis.`
            : `Confirma fechar o pagamento de ${competencia} com total líquido de ${valorFormatado}?`
        }
        rotuloConfirmar={confirmando === "reabrir" ? "Reabrir mês" : "Fechar pagamento"}
        variante={confirmando === "reabrir" ? "perigo" : "primario"}
        loading={pendente}
        onConfirmar={executarConfirmacao}
      />
    </div>
  );
}
