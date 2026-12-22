import { describe, expect, it } from "vitest";
import {
  abaValida,
  formatarData,
  formatarDataHora,
  formatarDataHoraCompacta,
  formatarDuracao,
  hojeIsoSaoPaulo,
  nomeStatusTratamento,
  saudacaoSaoPaulo,
  validarFormatoOs,
  type VendaFilaAuditoria,
} from "./auditoria-modelos";

describe("auditoria-modelos", () => {
  describe("validarFormatoOs", () => {
    it("aceita O.S. com 8 dígitos ou no formato X-XXXXXXXXXXXX (12 dígitos)", () => {
      expect(validarFormatoOs("12345678")).toBe(true);
      expect(validarFormatoOs("  12345678  ")).toBe(true);
      expect(validarFormatoOs("1-123456789012")).toBe(true);
    });

    it("rejeita formatos inválidos, vazios ou com letras", () => {
      expect(validarFormatoOs("")).toBe(false);
      expect(validarFormatoOs("   ")).toBe(false);
      expect(validarFormatoOs("1234567")).toBe(false);
      expect(validarFormatoOs("123456789")).toBe(false);
      expect(validarFormatoOs("1-12345678901")).toBe(false);
      expect(validarFormatoOs("12-123456789012")).toBe(false);
      expect(validarFormatoOs("1234567A")).toBe(false);
    });
  });

  describe("fuso America/Sao_Paulo (saudacaoSaoPaulo, hojeIsoSaoPaulo, formatarDataHora)", () => {
    it("calcula saudação conforme hora em São Paulo", () => {
      // 11:00Z = 08:00 SP -> Bom dia
      expect(saudacaoSaoPaulo(new Date("2026-06-10T11:00:00Z"))).toBe("Bom dia");
      // 16:00Z = 13:00 SP -> Boa tarde
      expect(saudacaoSaoPaulo(new Date("2026-06-10T16:00:00Z"))).toBe("Boa tarde");
      // 22:00Z = 19:00 SP -> Boa noite
      expect(saudacaoSaoPaulo(new Date("2026-06-10T22:00:00Z"))).toBe("Boa noite");
    });

    it("retorna data ISO YYYY-MM-DD em São Paulo", () => {
      expect(hojeIsoSaoPaulo()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(hojeIsoSaoPaulo(-1)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it("formata data e hora em São Paulo", () => {
      const dh = formatarDataHora("2026-06-10T18:30:00Z");
      expect(dh).toContain("10/06/2026");
      expect(dh).toContain("15:30");
      expect(formatarDataHoraCompacta("2026-06-10T18:30:00Z")).toBe("10/06 15:30");
      expect(formatarData("2026-06-10")).toBe("10/06/2026");
      expect(formatarData(null)).toBe("—");
    });
  });

  describe("formatarDuracao, abaValida e nomeStatusTratamento", () => {
    it("formata durações em segundos, minutos e horas", () => {
      expect(formatarDuracao(null)).toBe("—");
      expect(formatarDuracao(-5)).toBe("—");
      expect(formatarDuracao(42)).toBe("42s");
      expect(formatarDuracao(125)).toBe("2m05s");
      expect(formatarDuracao(3660)).toBe("1h01m");
    });

    it("valida aba de auditoria com fallback para lista", () => {
      expect(abaValida("resumo")).toBe("resumo");
      expect(abaValida(["tempo", "lista"])).toBe("tempo");
      expect(abaValida("desconhecida")).toBe("lista");
      expect(abaValida(undefined)).toBe("lista");
    });

    it("extrai nome do status de tratamento", () => {
      const base: VendaFilaAuditoria = { id: 1, data_criacao: "2026-12-22T12:00:00Z" };
      expect(nomeStatusTratamento({ ...base, status_tratamento_nome: "Em Auditoria" })).toBe("Em Auditoria");
      expect(nomeStatusTratamento({ ...base, status_tratamento: { id: 2, nome: "Aprovada" } })).toBe("Aprovada");
      expect(nomeStatusTratamento(base)).toBe("—");
    });
  });
});
