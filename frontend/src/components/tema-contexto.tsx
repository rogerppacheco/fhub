"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Toaster } from "sonner";

export type PreferenciaTema = "system" | "light" | "dark";
export type TemaResolvido = "light" | "dark";

export const CHAVE_TEMA = "fhub-tema";

const ouvintes = new Set<() => void>();

function notificarOuvintes() {
  for (const ouvir of ouvintes) ouvir();
}

function lerPreferencia(): PreferenciaTema {
  if (typeof window === "undefined") return "system";
  try {
    const salvo = window.localStorage.getItem(CHAVE_TEMA);
    if (salvo === "light" || salvo === "dark" || salvo === "system") return salvo;
  } catch {
    // localStorage indisponível (ex.: modo privado restrito)
  }
  return "system";
}

function sistemaEhEscuro(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolverTema(pref: PreferenciaTema): TemaResolvido {
  if (pref === "dark") return "dark";
  if (pref === "light") return "light";
  return sistemaEhEscuro() ? "dark" : "light";
}

function aplicarNoDocumento(resolvido: TemaResolvido) {
  if (typeof document === "undefined") return;
  const raiz = document.documentElement;
  if (resolvido === "dark") {
    raiz.setAttribute("data-theme", "dark");
  } else {
    raiz.removeAttribute("data-theme");
  }
}

function assinar(callback: () => void) {
  ouvintes.add(callback);
  if (typeof window === "undefined") {
    return () => {
      ouvintes.delete(callback);
    };
  }

  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const aoMudarSistema = () => {
    if (lerPreferencia() === "system") {
      aplicarNoDocumento(resolverTema("system"));
    }
    callback();
  };
  const aoMudarStorage = (evento: StorageEvent) => {
    if (evento.key === CHAVE_TEMA || evento.key === null) {
      aplicarNoDocumento(resolverTema(lerPreferencia()));
      callback();
    }
  };

  mq.addEventListener("change", aoMudarSistema);
  window.addEventListener("storage", aoMudarStorage);
  return () => {
    ouvintes.delete(callback);
    mq.removeEventListener("change", aoMudarSistema);
    window.removeEventListener("storage", aoMudarStorage);
  };
}

function getSnapshotPreferencia(): PreferenciaTema {
  return lerPreferencia();
}

function getServerSnapshotPreferencia(): PreferenciaTema {
  return "system";
}

function getSnapshotResolvido(): TemaResolvido {
  return resolverTema(lerPreferencia());
}

function getServerSnapshotResolvido(): TemaResolvido {
  return "light";
}

type ContextoTema = {
  preferencia: PreferenciaTema;
  resolvido: TemaResolvido;
  definirPreferencia: (nova: PreferenciaTema) => void;
};

const TemaContext = createContext<ContextoTema | null>(null);

export function ProvedorTema({ children }: { children: ReactNode }) {
  const preferencia = useSyncExternalStore(
    assinar,
    getSnapshotPreferencia,
    getServerSnapshotPreferencia,
  );
  const resolvido = useSyncExternalStore(
    assinar,
    getSnapshotResolvido,
    getServerSnapshotResolvido,
  );

  useEffect(() => {
    aplicarNoDocumento(resolvido);
  }, [resolvido]);

  const definirPreferencia = useCallback((nova: PreferenciaTema) => {
    try {
      if (nova === "system") {
        window.localStorage.removeItem(CHAVE_TEMA);
      } else {
        window.localStorage.setItem(CHAVE_TEMA, nova);
      }
    } catch {
      // ignora erro de persistência
    }
    aplicarNoDocumento(resolverTema(nova));
    notificarOuvintes();
  }, []);

  return (
    <TemaContext.Provider value={{ preferencia, resolvido, definirPreferencia }}>
      {children}
      <Toaster
        theme={resolvido}
        richColors
        closeButton
        position="bottom-right"
        toastOptions={{
          duration: 3000,
        }}
      />
    </TemaContext.Provider>
  );
}

export function useTema(): ContextoTema {
  const ctx = useContext(TemaContext);
  if (!ctx) {
    throw new Error("useTema deve ser usado dentro de ProvedorTema");
  }
  return ctx;
}
