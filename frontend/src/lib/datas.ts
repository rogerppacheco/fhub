/**
 * Helpers puros de data no fuso operacional `America/Sao_Paulo`.
 *
 * Evita deslocamento de dia entre 21h e 23h59 BRT (quando UTC já virou para o dia seguinte)
 * e centraliza cálculos de mês, ano, semana e duração de mês.
 */

const FORMATADOR_ISO_SP = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function partesSP(referencia: Date = new Date()): { ano: number; mes: number; dia: number } {
  const partes = FORMATADOR_ISO_SP.formatToParts(referencia);
  const ano = Number(partes.find((p) => p.type === "year")?.value ?? referencia.getUTCFullYear());
  const mes = Number(partes.find((p) => p.type === "month")?.value ?? referencia.getUTCMonth() + 1);
  const dia = Number(partes.find((p) => p.type === "day")?.value ?? referencia.getUTCDate());
  return { ano, mes, dia };
}

function formatarIsoUTC(ano: number, mes: number, dia: number): string {
  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** Data de hoje em `America/Sao_Paulo` no formato `YYYY-MM-DD`. */
export function hojeIsoSP(referencia: Date = new Date()): string {
  const { ano, mes, dia } = partesSP(referencia);
  return formatarIsoUTC(ano, mes, dia);
}

/** Mês atual (1 a 12) em `America/Sao_Paulo`. */
export function mesAtualSP(referencia: Date = new Date()): number {
  return partesSP(referencia).mes;
}

/** Ano atual (4 dígitos) em `America/Sao_Paulo`. */
export function anoAtualSP(referencia: Date = new Date()): number {
  return partesSP(referencia).ano;
}

/** Mês atual em `America/Sao_Paulo` no formato `YYYY-MM`. */
export function mesIsoAtualSP(referencia: Date = new Date()): string {
  const { ano, mes } = partesSP(referencia);
  return `${ano}-${String(mes).padStart(2, "0")}`;
}

/**
 * Quantidade de dias do mês informado (1..12) ou do mês atual em `America/Sao_Paulo`.
 * Trata corretamente anos bissextos.
 */
export function diasNoMesSP(
  ano?: number,
  mes?: number,
  referencia: Date = new Date(),
): number {
  const atual = partesSP(referencia);
  const a = ano ?? atual.ano;
  const m = mes ?? atual.mes;
  return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/**
 * Retorna a segunda-feira (`YYYY-MM-DD`) da semana correspondente a `ref`
 * (string `YYYY-MM-DD`, instância `Date`, ou hoje em `America/Sao_Paulo`).
 */
export function inicioSemanaIsoSP(ref?: string | Date): string {
  let ano: number;
  let mes: number;
  let dia: number;

  if (typeof ref === "string" && /^\d{4}-\d{2}-\d{2}$/.test(ref.trim())) {
    const [a, m, d] = ref.trim().split("-").map(Number);
    ano = a;
    mes = m;
    dia = d;
  } else {
    const p = partesSP(ref instanceof Date ? ref : new Date());
    ano = p.ano;
    mes = p.mes;
    dia = p.dia;
  }

  const dt = new Date(Date.UTC(ano, mes - 1, dia));
  const diaSemana = dt.getUTCDay(); // 0 = domingo, 1 = segunda ... 6 = sábado
  const diff = diaSemana === 0 ? -6 : 1 - diaSemana;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return formatarIsoUTC(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

/** Soma (ou subtrai) `dias` a uma data `YYYY-MM-DD` sem deslocamento de fuso. */
export function adicionarDiasIso(iso: string, dias: number): string {
  const [a, m, d] = iso.split("-").map(Number);
  if (!Number.isFinite(a) || !Number.isFinite(m) || !Number.isFinite(d)) return iso;
  return formatarIsoUTC(a, m, d + dias);
}

/** Formata data ISO (`YYYY-MM-DD` ou timestamp ISO) para `DD/MM/YYYY` em PT-BR sem deslocar dia. */
export function formatarDataBr(valor: string | null | undefined): string {
  const bruto = String(valor ?? "").trim();
  if (!bruto) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(bruto);
  if (m) return `${m[3]}/${m[2]}/${m[1]}`;
  return bruto;
}

const FORMATADOR_DATA_HORA_SP = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Formata timestamp ISO em `DD/MM/YYYY HH:mm` (America/Sao_Paulo) ou `DD/MM/YYYY` se só houver data. */
export function formatarDataHoraBr(valor: string | null | undefined): string {
  const bruto = String(valor ?? "").trim();
  if (!bruto) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(bruto)) return formatarDataBr(bruto);
  const dt = new Date(bruto);
  if (Number.isNaN(dt.getTime())) return formatarDataBr(bruto);
  return FORMATADOR_DATA_HORA_SP.format(dt).replace(",", "");
}
