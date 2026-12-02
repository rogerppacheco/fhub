import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Junta classes condicionais e resolve conflitos entre utilitários do Tailwind. */
export function cn(...classes: ClassValue[]) {
  return twMerge(clsx(classes));
}

/** Iniciais para avatares: "Empresa Matriz Fhub" -> "EM". */
export function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return "?";
  const primeira = partes[0][0];
  const segunda = partes.length > 1 ? partes[1][0] : (partes[0][1] ?? "");
  return (primeira + segunda).toUpperCase();
}
