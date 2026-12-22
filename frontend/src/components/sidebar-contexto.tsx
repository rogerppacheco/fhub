"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";

const CHAVE = "fhub-sidebar-collapsed";
const EVENTO_SIDEBAR = "fhub-sidebar-change";

type SidebarEstado = {
  colapsada: boolean;
  alternar: () => void;
};

const SidebarContexto = createContext<SidebarEstado | null>(null);

function assinar(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(EVENTO_SIDEBAR, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(EVENTO_SIDEBAR, callback);
  };
}

function lerSnapshot(): boolean {
  try {
    return localStorage.getItem(CHAVE) === "1";
  } catch {
    return false;
  }
}

function lerSnapshotServidor(): boolean {
  return false;
}

export function ProvedorSidebar({ children }: { children: ReactNode }) {
  const colapsada = useSyncExternalStore(assinar, lerSnapshot, lerSnapshotServidor);

  const alternar = useCallback(() => {
    const proximo = !lerSnapshot();
    try {
      localStorage.setItem(CHAVE, proximo ? "1" : "0");
    } catch {
      /* armazenamento indisponível */
    }
    window.dispatchEvent(new Event(EVENTO_SIDEBAR));
  }, []);

  const valor = useMemo(() => ({ colapsada, alternar }), [colapsada, alternar]);

  return <SidebarContexto.Provider value={valor}>{children}</SidebarContexto.Provider>;
}

export function useSidebar() {
  return useContext(SidebarContexto);
}
