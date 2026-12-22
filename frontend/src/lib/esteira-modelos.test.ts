import { describe, expect, it } from "vitest";
import {
  abaEsteiraValida,
  classeSelectStatusEsteira,
  enderecoVenda,
  flowDaAba,
  formatarDataCurta,
  formatarDataDiaMes,
  formatarDuracaoSegundos,
  hojeIsoSaoPaulo,
  idMotivoPendencia,
  idStatusEsteira,
  nomeMotivo,
  nomeStatusEsteira,
  podeAcessarAbaEsteira,
  rotuloListaAgendamento,
  rotuloPeriodo,
  statusFiltroDaAba,
  tipoMotivo,
  type VendaEsteira,
} from "./esteira-modelos";

describe("esteira-modelos", () => {
  describe("abas, permissões e mapeamentos de query", () => {
    it("valida aba e aplica fallback TODOS", () => {
      expect(abaEsteiraValida("AGENDADO")).toBe("AGENDADO");
      expect(abaEsteiraValida(["CHURN_TRATAMENTO"])).toBe("CHURN_TRATAMENTO");
      expect(abaEsteiraValida("INVALIDA")).toBe("TODOS");
      expect(abaEsteiraValida(undefined)).toBe("TODOS");
    });

    it("respeita permissões por aba", () => {
      const restrito = { vendasTotais: false, gestao: false, churn: true, tempo: false };
      expect(podeAcessarAbaEsteira("TODOS", restrito)).toBe(true);
      expect(podeAcessarAbaEsteira("PENDEN", restrito)).toBe(true);
      expect(podeAcessarAbaEsteira("CHURN_TRATAMENTO", restrito)).toBe(true);
      expect(podeAcessarAbaEsteira("GESTAO_APROVEITAMENTO", restrito)).toBe(false);
      expect(podeAcessarAbaEsteira("TEMPO_TRATAMENTO", restrito)).toBe(false);
    });

    it("mapeia flow e filtro de status", () => {
      expect(flowDaAba("INSTALADAS")).toBe("esteira_instaladas");
      expect(flowDaAba("VENDAS_TOTAIS")).toBe("esteira_todas");
      expect(flowDaAba("PENDEN")).toBe("esteira");
      expect(statusFiltroDaAba("AGENDADO")).toBe("AGENDADO");
      expect(statusFiltroDaAba("PENDEN")).toBe("PENDEN");
      expect(statusFiltroDaAba("TODOS")).toBeUndefined();
    });
  });

  describe("datas, durações e fuso America/Sao_Paulo", () => {
    it("formata datas curtas e dia/mês sem deslocar dia", () => {
      expect(formatarDataCurta("2026-12-22")).toBe("22/12/2026");
      expect(formatarDataDiaMes("2026-12-22")).toBe("22/12");
      expect(formatarDataCurta(null)).toBe("—");
      expect(hojeIsoSaoPaulo()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it("formata durações em segundos, minutos e horas", () => {
      expect(formatarDuracaoSegundos(0)).toBe("0s");
      expect(formatarDuracaoSegundos(-10)).toBe("0s");
      expect(formatarDuracaoSegundos("abc")).toBe("0s");
      expect(formatarDuracaoSegundos(45)).toBe("45s");
      expect(formatarDuracaoSegundos(125)).toBe("2m 05s");
      expect(formatarDuracaoSegundos(3720)).toBe("1h 02m");
    });
  });

  describe("seletores de status, motivo, lista de agendamento e estilo", () => {
    const base: VendaEsteira = { id: 10 };

    it("extrai IDs e nomes de status/motivo em formato plano ou aninhado", () => {
      expect(idStatusEsteira({ ...base, status_esteira_id: 7 })).toBe(7);
      expect(idStatusEsteira({ ...base, status_esteira: { id: 8, nome: "PENDENTE" } })).toBe(8);
      expect(nomeStatusEsteira({ ...base, status_esteira: { id: 8, nome: "PENDENTE" } })).toBe("PENDENTE");

      expect(idMotivoPendencia({ ...base, motivo_pendencia: { id: 3, nome: "Sem contato", tipo_pendencia: "CLIENTE" } })).toBe(3);
      expect(nomeMotivo({ ...base, motivo_pendencia: { id: 3, nome: "Sem contato", tipo_pendencia: "CLIENTE" } })).toBe("Sem contato");
      expect(tipoMotivo({ ...base, motivo_pendencia: { id: 3, nome: "Sem contato", tipo_pendencia: "CLIENTE" } })).toBe("CLIENTE");
    });

    it("gera rótulo da lista de agendamento e endereço", () => {
      expect(rotuloListaAgendamento({ ...base, vendedor_lista_agendamento_status: "CIENTE" })).toBe("Ciente");
      expect(
        rotuloListaAgendamento({
          ...base,
          vendedor_lista_agendamento_status: "REAGENDAR",
          vendedor_lista_reagendar_data: "2026-12-23",
          vendedor_lista_reagendar_turno: "MANHA",
        }),
      ).toBe("Reag. 23/12 Manhã");
      expect(
        rotuloListaAgendamento({ ...base, data_envio_lista_agendamento: "2026-12-22T10:00:00Z" }),
      ).toBe("Aguardando");
      expect(rotuloPeriodo("TARDE")).toBe("Tarde");

      expect(
        enderecoVenda({
          ...base,
          logradouro: "Rua A",
          numero_residencia: "100",
          bairro: "Centro",
          cidade: "Curitiba",
          estado: "PR",
          cep: "80010-000",
        }),
      ).toBe("Rua A, 100, Centro, Curitiba/PR, 80010-000");
    });

    it("retorna classes semânticas corretas por status", () => {
      expect(classeSelectStatusEsteira("INSTALADA")).toContain("emerald");
      expect(classeSelectStatusEsteira("AGENDADO")).toContain("sky");
      expect(classeSelectStatusEsteira("PENDENTE")).toContain("amber");
      expect(classeSelectStatusEsteira("CANCELADA")).toContain("rose");
      expect(classeSelectStatusEsteira("OUTRO")).toContain("bg-background");
    });
  });
});
