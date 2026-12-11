export const ABAS_QUALIDADE = [
  { valor: "tratamento", rotulo: "Tratamento" },
  { valor: "painel", rotulo: "Painel" },
  { valor: "dash_nio", rotulo: "Dashboard FPD" },
  { valor: "faltam", rotulo: "Faltam no CRM" },
  { valor: "envios", rotulo: "Envios" },
] as const;

export type AbaQualidade = (typeof ABAS_QUALIDADE)[number]["valor"];

export function abaQualidadeValida(v: unknown): AbaQualidade {
  const s = Array.isArray(v) ? v[0] : v;
  if (ABAS_QUALIDADE.some((a) => a.valor === s)) return s as AbaQualidade;
  return "tratamento";
}
