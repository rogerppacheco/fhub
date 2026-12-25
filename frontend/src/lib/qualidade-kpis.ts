import type { ItemKpi } from "@/components/ui/faixa-kpis";

function numero(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function formatarMoeda(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatarPercentual(v: number): string {
  return `${v.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

/** Constrói até 6 KPIs tipados em PT-BR a partir do payload da API (sem Object.entries cru). */
export function montarKpisQualidade(dados: Record<string, unknown>): ItemKpi[] {
  const kpis = (dados.kpis as Record<string, unknown> | undefined) || dados;
  const filas = (dados.filas as Record<string, unknown> | undefined) || {};
  const itens: ItemKpi[] = [];

  const total = numero(kpis.total) ?? numero(dados.total);
  const pagas = numero(kpis.pagas) ?? numero(filas.pagas);
  const abertas = numero(kpis.abertas) ?? numero(filas.abertos);
  const atrasados = numero(filas.atrasados);
  const taxaFpd = numero(kpis.taxa_fpd) ?? numero(filas.pct_fpd);
  const metaFpdPct = numero(kpis.meta_fpd_pct) ?? numero(dados.meta_fpd_pct) ?? 11;
  const valorTotal = numero(kpis.valor_total);

  if (total !== null) {
    itens.push({ id: "total", rotulo: "Contratos", valor: total });
  }
  if (pagas !== null) {
    itens.push({ id: "pagas", rotulo: "Pagas", valor: pagas, tom: pagas > 0 ? "positivo" : "neutro" });
  }
  if (atrasados !== null) {
    itens.push({
      id: "atrasados",
      rotulo: "Em atraso",
      valor: atrasados,
      tom: atrasados > 0 ? "negativo" : "neutro",
    });
  }
  if (abertas !== null) {
    itens.push({
      id: "abertas",
      rotulo: "Em aberto",
      valor: abertas,
      tom: abertas > 0 ? "alerta" : "neutro",
    });
  }
  if (taxaFpd !== null) {
    itens.push({
      id: "taxa_fpd",
      rotulo: "Taxa FPD",
      valor: formatarPercentual(taxaFpd),
      tom: taxaFpd > metaFpdPct ? "negativo" : "marca",
    });
  }
  if (valorTotal !== null) {
    itens.push({ id: "valor_total", rotulo: "Valor", valor: formatarMoeda(valorTotal) });
  }

  return itens.slice(0, 6);
}
