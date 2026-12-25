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

export const ROTULO_FAIXA_D10_15 = "0 a 15 dias";

export function rotuloBonusM10(status: unknown): string {
  const chave = String(status || "").toUpperCase();
  if (chave === "CONFIRMADO") return "Confirmado";
  if (chave === "POTENCIAL") return "Potencial";
  if (chave === "NAO_ELEGIVEL") return "Não elegível";
  return "Não elegível";
}

export function textoBadgeNaoVinculadas(dados: Record<string, unknown>): string | null {
  const n = numero(dados.linhas_nao_vinculadas_crm);
  if (n === null) return null;
  return `Não vinculadas ao CRM: ${n}`;
}

export function rotuloLinhaFaixaNio(chave: unknown, label: unknown): string {
  if (String(chave || "") === "d10_15") return ROTULO_FAIXA_D10_15;
  const texto = String(label || chave || "").trim();
  return texto || "—";
}

export function valorCelulaDashboardNio(
  coluna: Record<string, unknown>,
  linha: Record<string, unknown>,
): string {
  const chave = String(linha.chave || "");
  if (String(linha.tipo || "") === "faixa") {
    const faixas = coluna.faixas && typeof coluna.faixas === "object" ? (coluna.faixas as Record<string, unknown>) : {};
    const n = numero(faixas[chave]);
    return n === null ? "0" : String(n);
  }
  if (chave === "pct_aberto") {
    const n = numero(coluna.pct_aberto);
    return n === null ? "—" : `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
  }
  const n = numero(coluna[chave]);
  if (n !== null) return String(n);
  const bruto = coluna[chave];
  return bruto == null || bruto === "" ? "—" : String(bruto);
}

export function tomBonusM10(status: unknown): "positivo" | "alerta" | "neutro" {
  const chave = String(status || "").toUpperCase();
  if (chave === "CONFIRMADO") return "positivo";
  if (chave === "POTENCIAL") return "alerta";
  return "neutro";
}

export function textoValorBonus(valor: unknown): string {
  const n = numero(valor);
  if (n === null || n <= 0) return "";
  return ` · ${n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}`;
}

/** Constrói KPIs tipados em PT-BR a partir do payload da API (sem Object.entries cru). */
export function montarKpisQualidade(dados: Record<string, unknown>): ItemKpi[] {
  const kpis = (dados.kpis as Record<string, unknown> | undefined) || dados;
  const filas = (dados.filas as Record<string, unknown> | undefined) || {};
  const itens: ItemKpi[] = [];

  const total = numero(kpis.total) ?? numero(dados.total);
  const pagasBrutas = numero(kpis.pagas) ?? numero(filas.pagas);
  const abertas = numero(kpis.abertas) ?? numero(filas.abertos);
  const atrasados = numero(filas.atrasados);
  const taxaFpd = numero(kpis.taxa_fpd) ?? numero(filas.pct_fpd);
  const metaFpdPct = numero(kpis.meta_fpd_pct) ?? numero(dados.meta_fpd_pct) ?? 11;
  const valorTotal = numero(kpis.valor_real) ?? numero(kpis.valor_total);
  const acordo = numero(kpis.acordo_ajuste);
  const cancelada = numero(kpis.cancelada_inadimplencia);
  const pctAberto = numero(kpis.pct_em_aberto) ?? numero(filas.pct_em_aberto);
  const estimado = numero(kpis.valor_estimado_plano);
  const pagas =
    pagasBrutas !== null && acordo !== null && pagasBrutas >= acordo ? pagasBrutas - acordo : pagasBrutas;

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
  if (acordo !== null) {
    itens.push({ id: "acordo_ajuste", rotulo: "Acordo / Ajuste", valor: acordo });
  }
  if (cancelada !== null) {
    itens.push({
      id: "cancelada_inadimplencia",
      rotulo: "Cancelada p/ inadimplência",
      valor: cancelada,
      tom: cancelada > 0 ? "negativo" : "neutro",
    });
  }
  if (abertas !== null) {
    itens.push({
      id: "abertas",
      rotulo: pctAberto !== null ? `Em aberto (${formatarPercentual(pctAberto)})` : "Em aberto",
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
  if (estimado !== null && estimado > 0) {
    itens.push({ id: "valor_estimado", rotulo: "Estimado", valor: formatarMoeda(estimado), tom: "alerta" });
  }

  return itens.slice(0, 10);
}
