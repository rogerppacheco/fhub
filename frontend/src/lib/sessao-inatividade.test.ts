import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CHAVE_ATIVIDADE,
  atividadeMaisRecente,
  criarThrottle,
  deveEncerrarPorInatividade,
  devePausarPolling,
  faixaDoEscudo,
  formatarMmSs,
  idleMs,
  refreshBloqueadoPorAtividade,
  restanteInatividadeMs,
  sessaoExpiradaPorInatividade,
} from "./sessao-inatividade";

const LIMITE = idleMs(30);
const INICIO = Date.parse("2026-12-26T20:00:00.000Z");

describe("controle de sessão em dois níveis", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(INICIO);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("conta o tempo restante e troca a faixa do escudo", () => {
    expect(formatarMmSs(restanteInatividadeMs(INICIO, INICIO, LIMITE))).toBe("30:00");
    expect(faixaDoEscudo(restanteInatividadeMs(INICIO, INICIO, LIMITE))).toBe("verde");

    vi.setSystemTime(INICIO + 25 * 60_000 + 1_000);
    const ambar = restanteInatividadeMs(INICIO, Date.now(), LIMITE);
    expect(ambar).toBeLessThan(5 * 60_000);
    expect(faixaDoEscudo(ambar)).toBe("ambar");
    expect(formatarMmSs(ambar)).toBe("04:59");

    vi.setSystemTime(INICIO + 28 * 60_000 + 1_000);
    const vermelho = restanteInatividadeMs(INICIO, Date.now(), LIMITE);
    expect(vermelho).toBeLessThan(2 * 60_000);
    expect(faixaDoEscudo(vermelho)).toBe("vermelho");
    expect(formatarMmSs(vermelho)).toBe("01:59");
  });

  it("respeita o throttle do mousemove e aceita atividade de outra aba", () => {
    const throttle = criarThrottle(1000);
    expect(throttle(INICIO)).toBe(true);
    expect(throttle(INICIO + 400)).toBe(false);
    expect(throttle(INICIO + 1000)).toBe(true);

    const memoria = new Map<string, string>();
    memoria.set(CHAVE_ATIVIDADE, String(INICIO));
    const evento = { key: CHAVE_ATIVIDADE, newValue: String(INICIO + 5_000) };
    const remoto = Number(evento.newValue);
    const atual = atividadeMaisRecente(Number(memoria.get(CHAVE_ATIVIDADE)), remoto);
    expect(atual).toBe(INICIO + 5_000);
    expect(restanteInatividadeMs(atual, INICIO + 5_000, LIMITE)).toBe(LIMITE);
  });

  it("encerra em 30 minutos pelo helper único, sem alert e com destino de inatividade", async () => {
    const alertSpy = vi.fn();
    vi.stubGlobal("alert", alertSpy);
    const logout = vi.fn(async () => undefined);
    let destino = "";

    vi.setSystemTime(INICIO + LIMITE);
    const restante = restanteInatividadeMs(INICIO, Date.now(), LIMITE);
    expect(sessaoExpiradaPorInatividade(INICIO, Date.now(), LIMITE)).toBe(true);
    if (
      deveEncerrarPorInatividade({
        restanteMs: restante,
        chamadaAtiva: false,
        trocaSenhaObrigatoria: false,
      })
    ) {
      await logout();
      destino = "/login?motivo=inatividade";
    }

    expect(logout).toHaveBeenCalledTimes(1);
    expect(destino).toBe("/login?motivo=inatividade");
    expect(alertSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("não encerra a sessão durante chamada WebRTC ativa", () => {
    vi.setSystemTime(INICIO + LIMITE + 5_000);
    const restante = restanteInatividadeMs(INICIO, Date.now(), LIMITE);
    expect(restante).toBe(0);
    expect(
      deveEncerrarPorInatividade({
        restanteMs: restante,
        chamadaAtiva: true,
        trocaSenhaObrigatoria: false,
      }),
    ).toBe(false);
  });

  it("pausa o polling após 5 minutos com a aba oculta e libera ao voltar", () => {
    const ocultaDesde = INICIO;
    vi.setSystemTime(INICIO + 5 * 60_000);
    expect(
      devePausarPolling({
        ocultaDesde,
        agora: Date.now(),
        pausaMs: 300_000,
        chamadaAtiva: false,
        uploadEmAndamento: false,
      }),
    ).toBe(true);

    expect(
      devePausarPolling({
        ocultaDesde,
        agora: Date.now(),
        pausaMs: 300_000,
        chamadaAtiva: true,
        uploadEmAndamento: false,
      }),
    ).toBe(false);

    const visivelDeNovo = devePausarPolling({
      ocultaDesde: null,
      agora: Date.now(),
      pausaMs: 300_000,
      chamadaAtiva: false,
      uploadEmAndamento: false,
    });
    expect(visivelDeNovo).toBe(false);
  });

  it("não renova sessão com cookie ausente, inválido ou no futuro", () => {
    expect(refreshBloqueadoPorAtividade(undefined, INICIO, LIMITE)).toBe(true);
    expect(refreshBloqueadoPorAtividade("abc", INICIO, LIMITE)).toBe(true);
    expect(refreshBloqueadoPorAtividade(String(INICIO + 10 * 60_000), INICIO, LIMITE)).toBe(true);
    expect(refreshBloqueadoPorAtividade(String(INICIO), INICIO, LIMITE)).toBe(false);
  });
});
