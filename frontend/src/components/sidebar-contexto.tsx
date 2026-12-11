"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

const CHAVE = "fhub-sidebar-collapsed";

type SidebarEstado = {
  colapsada: boolean;
  alternar: () => void;
};

const SidebarContexto = createContext<SidebarEstado | null>(null);

export function ProvedorSidebar({ children }: { children: ReactNode }) {
  const [colapsada, setColapsada] = useState(false);

  useEffect(() => {
    try {
      setColapsada(localStorage.getItem(CHAVE) === "1");
    } catch {
      /* armazenamento indisponível */
    }
  }, []);

  const alternar = useCallback(() => {
    setColapsada((atual) => {
      const proximo = !atual;
      try {
        localStorage.setItem(CHAVE, proximo ? "1" : "0");
      } catch {
        /* armazenamento indisponível */
      }
      return proximo;
    });
  }, []);

  const valor = useMemo(() => ({ colapsada, alternar }), [colapsada, alternar]);

  return <SidebarContexto.Provider value={valor}>{children}</SidebarContexto.Provider>;
}

export function useSidebar() {
  return useContext(SidebarContexto);
}
