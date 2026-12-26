/**
 * Regras puras do controle de sessão em dois níveis.
 *
 * Não lê token nem dado pessoal: só compara instantes e limiares.
 * O proxy e o navegador usam as mesmas contas para não divergir.
 */

export const CHAVE_ATIVIDADE = "fhub:lastActivityAt";
export const CANAL_SESSAO = "fhub:session";
export const COOKIE_ATIVIDADE = "fhub_atividade";
export const EVENTO_POLLING_RETOMADO = "fhub:polling-retomado";

export const IDLE_MINUTOS_PADRAO = 30;
export const PAUSA_OCULTA_MS_PADRAO = 300_000;
export const AVISO_RESTANTE_MS = 120_000;
export const FAIXA_AMBAR_MS = 300_000;
export const THROTTLE_ATIVIDADE_MS = 1_000;
/** Folga para relógio do navegador um pouco adiantado. Além disso, o timestamp futuro é inválido. */
export const FOLGA_RELOGIO_MS = 60_000;

export type FaixaEscudo = "verde" | "ambar" | "vermelho";

export function minutosIdle(valor: string | undefined): number {
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0) return IDLE_MINUTOS_PADRAO;
  return n;
}

export function pausaOcultaMs(valor: string | undefined): number {
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0) return PAUSA_OCULTA_MS_PADRAO;
  return n;
}

export function idleMs(minutos = IDLE_MINUTOS_PADRAO): number {
  return minutos * 60_000;
}

export function lerTimestamp(valor: string | null | undefined): number | null {
  if (valor == null || valor === "") return null;
  const n = Number(valor);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

/** Tempo restante de inatividade. Nunca negativo. */
export function restanteInatividadeMs(
  ultimoAtividadeEm: number,
  agora: number,
  limiteMs: number,
): number {
  const decorrido = agora - ultimoAtividadeEm;
  if (decorrido >= limiteMs) return 0;
  return limiteMs - decorrido;
}

/**
 * Timestamp aceito para renovar a sessão.
 * Ausente, não numérico ou futuro além da folga não libera refresh.
 */
export function atividadeAceitaParaRefresh(
  valor: string | null | undefined,
  agora: number,
): number | null {
  const ts = lerTimestamp(valor);
  if (ts == null) return null;
  if (ts > agora + FOLGA_RELOGIO_MS) return null;
  return ts;
}

export function sessaoExpiradaPorInatividade(
  ultimoAtividadeEm: number | null,
  agora: number,
  limiteMs: number,
): boolean {
  if (ultimoAtividadeEm == null) return false;
  return agora - ultimoAtividadeEm >= limiteMs;
}

/** Sem timestamp aceito, a renovação silenciosa fica bloqueada. */
export function refreshBloqueadoPorAtividade(
  valor: string | null | undefined,
  agora: number,
  limiteMs: number,
): boolean {
  const ts = atividadeAceitaParaRefresh(valor, agora);
  if (ts == null) return true;
  return sessaoExpiradaPorInatividade(ts, agora, limiteMs);
}

export function faixaDoEscudo(restanteMs: number): FaixaEscudo {
  if (restanteMs < AVISO_RESTANTE_MS) return "vermelho";
  if (restanteMs < FAIXA_AMBAR_MS) return "ambar";
  return "verde";
}

export function formatarMmSs(restanteMs: number): string {
  const total = Math.max(0, Math.ceil(restanteMs / 1000));
  const minutos = Math.floor(total / 60);
  const segundos = total % 60;
  return `${String(minutos).padStart(2, "0")}:${String(segundos).padStart(2, "0")}`;
}

export function devePausarPolling(opcoes: {
  ocultaDesde: number | null;
  agora: number;
  pausaMs: number;
  chamadaAtiva: boolean;
  uploadEmAndamento: boolean;
}): boolean {
  if (opcoes.chamadaAtiva || opcoes.uploadEmAndamento) return false;
  if (opcoes.ocultaDesde == null) return false;
  return opcoes.agora - opcoes.ocultaDesde >= opcoes.pausaMs;
}

export function deveEncerrarPorInatividade(opcoes: {
  restanteMs: number;
  chamadaAtiva: boolean;
  trocaSenhaObrigatoria: boolean;
}): boolean {
  if (opcoes.chamadaAtiva || opcoes.trocaSenhaObrigatoria) return false;
  return opcoes.restanteMs <= 0;
}

/** Aceita o registro só quando ele é mais novo que o instante já conhecido. */
export function atividadeMaisRecente(atual: number, candidato: number | null): number {
  if (candidato == null) return atual;
  return candidato > atual ? candidato : atual;
}

export function criarThrottle(intervaloMs: number) {
  let ultimo = Number.NEGATIVE_INFINITY;
  return (agora: number, forcar = false): boolean => {
    if (!forcar && agora - ultimo < intervaloMs) return false;
    ultimo = agora;
    return true;
  };
}
