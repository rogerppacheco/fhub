import { describe, expect, it } from "vitest";
import {
  adicionarDiasIso,
  anoAtualSP,
  diasNoMesSP,
  formatarDataBr,
  formatarDataHoraBr,
  hojeIsoSP,
  inicioSemanaIsoSP,
  mesAtualSP,
  mesIsoAtualSP,
} from "./datas";

describe("datas (fuso America/Sao_Paulo)", () => {
  describe("virada de dia após 21h BRT (UTC já no dia seguinte)", () => {
    it("mantém o dia de São Paulo às 22:30 BRT (01:30 UTC do dia seguinte)", () => {
      // 2026-06-11T01:30:00Z = 2026-06-10 22:30 BRT
      const noiteBRT = new Date("2026-06-11T01:30:00Z");
      expect(hojeIsoSP(noiteBRT)).toBe("2026-06-10");
      expect(mesAtualSP(noiteBRT)).toBe(6);
      expect(anoAtualSP(noiteBRT)).toBe(2026);
      expect(mesIsoAtualSP(noiteBRT)).toBe("2026-06");
    });

    it("mantém o mês anterior na virada de mês às 23:00 BRT", () => {
      // 2026-04-01T02:00:00Z = 2026-03-31 23:00 BRT
      const viradaMes = new Date("2026-04-01T02:00:00Z");
      expect(hojeIsoSP(viradaMes)).toBe("2026-03-31");
      expect(mesAtualSP(viradaMes)).toBe(3);
      expect(mesIsoAtualSP(viradaMes)).toBe("2026-03");
    });

    it("mantém o ano anterior na virada de Réveillon às 22:00 BRT", () => {
      // 2027-01-01T01:00:00Z = 2026-12-31 22:00 BRT
      const reveillon = new Date("2027-01-01T01:00:00Z");
      expect(hojeIsoSP(reveillon)).toBe("2026-12-31");
      expect(anoAtualSP(reveillon)).toBe(2026);
      expect(mesAtualSP(reveillon)).toBe(12);
    });
  });

  describe("diasNoMesSP (incluindo ano bissexto)", () => {
    it("retorna 29 para fevereiro de ano bissexto e 28 para ano comum", () => {
      expect(diasNoMesSP(2024, 2)).toBe(29);
      expect(diasNoMesSP(2026, 2)).toBe(28);
      expect(diasNoMesSP(2026, 4)).toBe(30);
      expect(diasNoMesSP(2026, 12)).toBe(31);
    });

    it("usa a referência em SP quando ano/mês não são passados", () => {
      // 2024-03-01T01:00:00Z = 2024-02-29 22:00 BRT (fevereiro bissexto)
      expect(diasNoMesSP(undefined, undefined, new Date("2024-03-01T01:00:00Z"))).toBe(29);
    });
  });

  describe("inicioSemanaIsoSP e adicionarDiasIso", () => {
    it("retorna a segunda-feira correta para domingo, segunda e quarta", () => {
      // 2026-12-27 é domingo -> segunda é 2026-12-21
      expect(inicioSemanaIsoSP("2026-12-27")).toBe("2026-12-21");
      // 2026-12-21 é segunda -> 2026-12-21
      expect(inicioSemanaIsoSP("2026-12-21")).toBe("2026-12-21");
      // 2026-12-23 é quarta -> 2026-12-21
      expect(inicioSemanaIsoSP("2026-12-23")).toBe("2026-12-21");
    });

    it("respeita SP quando recebe Date na noite de domingo (UTC já é segunda)", () => {
      // 2026-12-28T01:00:00Z = 2026-12-27 22:00 BRT (domingo) -> segunda ainda é 2026-12-21
      expect(inicioSemanaIsoSP(new Date("2026-12-28T01:00:00Z"))).toBe("2026-12-21");
    });

    it("soma e subtrai dias cruzando virada de mês/ano", () => {
      expect(adicionarDiasIso("2024-02-28", 1)).toBe("2024-02-29");
      expect(adicionarDiasIso("2024-02-28", 2)).toBe("2024-03-01");
      expect(adicionarDiasIso("2026-12-31", 1)).toBe("2027-01-01");
      expect(adicionarDiasIso("2026-01-01", -1)).toBe("2025-12-31");
    });

    it("formata data ISO para PT-BR sem deslocamento de fuso", () => {
      expect(formatarDataBr("1990-05-15")).toBe("15/05/1990");
      expect(formatarDataBr("2026-12-22T01:30:00Z")).toBe("22/12/2026");
      expect(formatarDataBr("15/05/1990")).toBe("15/05/1990");
      expect(formatarDataBr("")).toBe("—");
      expect(formatarDataBr(null)).toBe("—");
    });

    it("formata data e hora ISO em BRT (America/Sao_Paulo)", () => {
      expect(formatarDataHoraBr("2026-06-11T01:30:00Z")).toBe("10/06/2026 22:30");
      expect(formatarDataHoraBr("2026-12-23")).toBe("23/12/2026");
      expect(formatarDataHoraBr("")).toBe("—");
      expect(formatarDataHoraBr(null)).toBe("—");
    });
  });
});
