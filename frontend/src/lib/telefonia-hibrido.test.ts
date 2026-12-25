import { describe, expect, it } from "vitest";

import {
  camposDoProvedor,
  conflitoChamadaAtiva,
  formTelefoniaDeConfig,
  montarPayloadTelefonia,
  trocarAbaModal,
} from "./telefonia-hibrido";

describe("seletor híbrido de telefonia", () => {
  it("troca de aba sem perder os dados da empresa", () => {
    const inicial = { aba: "dados" as const, dados: { nome: "Acme Telecom", cnpj: "00.000.000/0001-00" } };
    const telefonia = trocarAbaModal(inicial, "telefonia");
    const volta = trocarAbaModal(telefonia, "dados");
    expect(telefonia.aba).toBe("telefonia");
    expect(volta.dados).toEqual(inicial.dados);
    expect(volta.dados.nome).toBe("Acme Telecom");
  });

  it("renderiza campos conforme o provedor", () => {
    expect(camposDoProvedor("twilio")).toBe("twilio");
    expect(camposDoProvedor("zenvia")).toBe("zenvia");
    expect(camposDoProvedor("sonax")).toBe("sonax");
    expect(camposDoProvedor("desativado")).toBe("desativado");
  });

  it("não envia segredo vazio e preserva o valor já salvo", () => {
    const form = formTelefoniaDeConfig({
      provedor: "twilio",
      ativo: true,
      has_auth_token: true,
      has_api_key_secret: true,
    });
    const payload = montarPayloadTelefonia(form, { governanca: true });
    expect(payload.twilio_auth_token).toBeUndefined();
    expect(payload.twilio_api_key_secret).toBeUndefined();
    expect("twilio_auth_token" in payload).toBe(false);
  });

  it("detecta HTTP 409 de chamada ativa para confirmação", () => {
    expect(conflitoChamadaAtiva(409, { detail: "ativas", chamadas_ativas_count: 2 })).toBe(2);
    expect(conflitoChamadaAtiva(200, { chamadas_ativas_count: 2 })).toBeNull();
    const form = formTelefoniaDeConfig({ provedor: "sonax", ativo: true });
    const confirmado = montarPayloadTelefonia(form, { governanca: true, confirmarTroca: true });
    expect(confirmado.confirmar_troca_com_chamada_ativa).toBe(true);
  });

  it("mantém o payload de teste separado do salvamento", () => {
    const form = formTelefoniaDeConfig({ provedor: "twilio", ativo: true });
    const payload = montarPayloadTelefonia(form, { governanca: false });
    expect(payload.modo_conta).toBeUndefined();
    expect(payload.provedor).toBe("twilio");
  });
});
