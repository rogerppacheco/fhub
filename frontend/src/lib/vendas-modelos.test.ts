import { describe, expect, it } from "vitest";
import {
  abaVendasValida,
  formatarData,
  formatarDataHora,
  formatarDataHoraCompacta,
  formatarDiaMes,
  formatarMoedaBRL,
  nomeDaFormaDePagamento,
  nomeDoPlano,
  nomeDoStatusEsteira,
  nomeDoStatusTratamento,
  periodoMesAtualSP,
  rotuloPeriodo,
  viewDaAba,
  type VendaResumo,
} from "./vendas-modelos";

describe("vendas-modelos", () => {
  describe("abaVendasValida e viewDaAba", () => {
    it("respeita RBAC de equipe e faz fallback para minhas quando vendedor restrito", () => {
      expect(abaVendasValida(undefined, false)).toBe("minhas");
      expect(abaVendasValida("equipe", false)).toBe("minhas");
      expect(abaVendasValida("geral", false)).toBe("minhas");
      expect(abaVendasValida("dashboard", false)).toBe("dashboard");
      expect(abaVendasValida(["equipe", "minhas"], true)).toBe("equipe");
      expect(abaVendasValida(undefined, true)).toBe("equipe");
      expect(abaVendasValida("minhas", true)).toBe("minhas");
    });

    it("mapeia aba para parâmetro view da API", () => {
      expect(viewDaAba("equipe")).toBe("geral");
      expect(viewDaAba("minhas")).toBe("minhas_vendas");
      expect(viewDaAba("dashboard")).toBe("minhas_vendas");
    });
  });

  describe("periodoMesAtualSP (fuso America/Sao_Paulo)", () => {
    it("mantém o mês correto na virada UTC→SP (dia 01 01:30Z ainda é último dia do mês anterior em SP)", () => {
      // 2026-03-01T01:30:00Z = 2026-02-28 22:30 em America/Sao_Paulo (UTC-3)
      const virada = new Date("2026-03-01T01:30:00Z");
      expect(periodoMesAtualSP(virada)).toEqual({
        ano: 2026,
        mes: 2,
        dataInicio: "2026-02-01",
        dataFim: "2026-02-28",
      });
    });

    it("calcula último dia corretamente em ano bissexto", () => {
      const fevBissexto = new Date("2024-02-15T15:00:00Z");
      expect(periodoMesAtualSP(fevBissexto)).toEqual({
        ano: 2024,
        mes: 2,
        dataInicio: "2024-02-01",
        dataFim: "2024-02-29",
      });
    });
  });

  describe("formatação de datas e moeda", () => {
    it("formata data/hora em America/Sao_Paulo", () => {
      // 2026-06-10T18:45:00Z -> 10/06/2026, 15:45 em SP (UTC-3)
      const formatada = formatarDataHora("2026-06-10T18:45:00Z");
      expect(formatada).toContain("10/06/2026");
      expect(formatada).toContain("15:45");

      const compacta = formatarDataHoraCompacta("2026-06-10T18:45:00Z");
      expect(compacta).toBe("10/06 15:45");
    });

    it("trata valores vazios ou inválidos com segurança", () => {
      expect(formatarDataHora(null)).toBe("—");
      expect(formatarDataHora(undefined)).toBe("—");
      expect(formatarDataHora("data-invalida")).toBe("data-invalida");
      expect(formatarData("2026-12-22")).toBe("22/12/2026");
      expect(formatarDiaMes("2026-12-22")).toBe("22/12");
      expect(formatarData("")).toBe("—");
    });

    it("formata moeda BRL com fallback", () => {
      expect(formatarMoedaBRL(1234.5)).toMatch(/R\$\s*1\.234,50/);
      expect(formatarMoedaBRL("99.9")).toMatch(/R\$\s*99,90/);
      expect(formatarMoedaBRL(null)).toBe("—");
      expect(formatarMoedaBRL(Number.NaN)).toBe("—");
    });
  });

  describe("seletores de rótulos de venda", () => {
    const base: VendaResumo = {
      id: 1,
      cliente_nome_razao_social: "Cliente Teste",
      cliente_cpf_cnpj: "52998224725",
      data_criacao: "2026-12-22T12:00:00Z",
    };

    it("prioriza campo plano_nome/status_*_nome e faz fallback para objeto aninhado", () => {
      expect(nomeDoPlano({ ...base, plano_nome: "Fibra 600" })).toBe("Fibra 600");
      expect(nomeDoPlano({ ...base, plano: { id: 1, nome: "Fibra 300" } })).toBe("Fibra 300");
      expect(nomeDoPlano(base)).toBe("—");

      expect(nomeDaFormaDePagamento({ ...base, forma_pagamento: { id: 2, nome: "Boleto" } })).toBe("Boleto");
      expect(nomeDoStatusTratamento({ ...base, status_tratamento_nome: "Aprovada" })).toBe("Aprovada");
      expect(nomeDoStatusEsteira({ ...base, status_esteira: { id: 3, nome: "AGENDADO" } })).toBe("AGENDADO");
    });

    it("normaliza período de agendamento", () => {
      expect(rotuloPeriodo("MANHA")).toBe("Manhã");
      expect(rotuloPeriodo("manhã")).toBe("Manhã");
      expect(rotuloPeriodo("tarde")).toBe("Tarde");
      expect(rotuloPeriodo("COMERCIAL")).toBe("COMERCIAL");
      expect(rotuloPeriodo(null)).toBe("");
    });
  });
});
