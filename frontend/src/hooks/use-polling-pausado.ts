"use client";

import { useEffect, useSyncExternalStore } from "react";

import { assinarPausaPolling, pollingEstaPausado } from "@/lib/sessao-cliente";
import { EVENTO_POLLING_RETOMADO } from "@/lib/sessao-inatividade";

function assinar(ouvinte: () => void): () => void {
  return assinarPausaPolling(ouvinte);
}

function lerPausa(): boolean {
  return pollingEstaPausado();
}

function lerPausaServidor(): boolean {
  return false;
}

export function usePollingPausado(): boolean {
  return useSyncExternalStore(assinar, lerPausa, lerPausaServidor);
}

/** Dispara `aoRetomar` uma vez quando a aba volta depois da pausa. */
export function useRetomadaPolling(aoRetomar: () => void): void {
  useEffect(() => {
    const ouvir = () => aoRetomar();
    window.addEventListener(EVENTO_POLLING_RETOMADO, ouvir);
    return () => window.removeEventListener(EVENTO_POLLING_RETOMADO, ouvir);
  }, [aoRetomar]);
}
