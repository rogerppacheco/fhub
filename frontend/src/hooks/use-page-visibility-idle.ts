"use client";

import { useEffect, useState } from "react";

import {
  chamadaWebRtcAtiva,
  definirPollingPausado,
  emitirRetomadaPolling,
  uploadEstaEmAndamento,
} from "@/lib/sessao-cliente";
import { devePausarPolling, pausaOcultaMs } from "@/lib/sessao-inatividade";

/**
 * Pausa pollings depois que a aba fica oculta pelo tempo configurado.
 * Chamada WebRTC e upload em andamento impedem a pausa.
 */
export function usePageVisibilityIdle(
  pausaMs = pausaOcultaMs(process.env.NEXT_PUBLIC_HIDDEN_POLL_PAUSE_MS),
): boolean {
  const [pausado, setPausado] = useState(false);

  useEffect(() => {
    let ocultaDesde: number | null = document.hidden ? Date.now() : null;
    let timer: number | null = null;

    const aplicar = (proximo: boolean) => {
      setPausado(proximo);
      definirPollingPausado(proximo);
    };

    const avaliar = () => {
      const proximo = devePausarPolling({
        ocultaDesde,
        agora: Date.now(),
        pausaMs,
        chamadaAtiva: chamadaWebRtcAtiva(),
        uploadEmAndamento: uploadEstaEmAndamento(),
      });
      aplicar(proximo);
    };

    const agendar = () => {
      if (timer != null) window.clearTimeout(timer);
      timer = null;
      if (!document.hidden || ocultaDesde == null) return;
      const falta = Math.max(0, pausaMs - (Date.now() - ocultaDesde));
      timer = window.setTimeout(avaliar, falta);
    };

    const aoMudarVisibilidade = () => {
      if (document.hidden) {
        ocultaDesde = Date.now();
        agendar();
        return;
      }
      const estavaPausado = devePausarPolling({
        ocultaDesde,
        agora: Date.now(),
        pausaMs,
        chamadaAtiva: false,
        uploadEmAndamento: false,
      });
      ocultaDesde = null;
      if (timer != null) window.clearTimeout(timer);
      timer = null;
      aplicar(false);
      if (estavaPausado) emitirRetomadaPolling();
    };

    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    if (document.hidden) agendar();

    return () => {
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
      if (timer != null) window.clearTimeout(timer);
      definirPollingPausado(false);
    };
  }, [pausaMs]);

  return pausado;
}
