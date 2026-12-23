import { describe, expect, it } from "vitest";

import {
  formatarCpfCnpj,
  formatarTelefone,
  telefoneParaWhatsapp,
} from "./clientes-modelos";

describe("clientes-modelos", () => {
  it("formata CPF de 11 digitos", () => {
    expect(formatarCpfCnpj("12345678901")).toBe("123.456.789-01");
    expect(formatarCpfCnpj("123.456.789-01")).toBe("123.456.789-01");
  });

  it("formata CNPJ de 14 digitos", () => {
    expect(formatarCpfCnpj("12345678000199")).toBe("12.345.678/0001-99");
  });

  it("preserva valores fora do padrao ou vazios", () => {
    expect(formatarCpfCnpj("")).toBe("—");
    expect(formatarCpfCnpj("EXT-999")).toBe("EXT-999");
  });

  it("formata telefones moveis e fixos brasileiros com ou sem DDI 55", () => {
    expect(formatarTelefone("11987654321")).toBe("(11) 98765-4321");
    expect(formatarTelefone("5511987654321")).toBe("(11) 98765-4321");
    expect(formatarTelefone("3132221100")).toBe("(31) 3222-1100");
    expect(formatarTelefone("")).toBe("—");
  });

  it("normaliza telefone para link interno de WhatsApp", () => {
    expect(telefoneParaWhatsapp("(11) 98765-4321")).toBe("5511987654321");
    expect(telefoneParaWhatsapp("5511987654321")).toBe("5511987654321");
    expect(telefoneParaWhatsapp("123")).toBeNull();
  });
});
