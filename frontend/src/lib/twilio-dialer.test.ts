import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { configTelefoniaSemSegredos } from "./telefonia-admin";
import {
  edgeTwilioPermitido,
  formatarCronometro,
  mensagemErroTwilio,
  provedorDasOpcoes,
  rotuloStatusDiscador,
} from "./twilio-dialer";

vi.mock("@twilio/voice-sdk", () => ({
  Device: class {
    token: string;
    opts: { edge?: string };
    constructor(token: string, opts: { edge?: string }) {
      this.token = token;
      this.opts = opts;
    }
    connect = vi.fn();
    destroy = vi.fn();
  },
}));

describe("contrato opcoes-ligacao e discador Twilio", () => {
  it("lê provider/suporta_webrtc sem exigir credenciais", () => {
    expect(provedorDasOpcoes({ provider: "twilio", voice_provider: "twilio", suporta_webrtc: true })).toBe(
      "twilio",
    );
    expect(provedorDasOpcoes({ voice_provider: "sonax" })).toBe("sonax");
    expect(provedorDasOpcoes({ provider: "desativado" })).toBe("desativado");
  });

  it("aceita apenas edge permitido vindo do backend", () => {
    expect(edgeTwilioPermitido("sao-paulo")).toBe("sao-paulo");
    expect(edgeTwilioPermitido("edge-inventado")).toBe("sao-paulo");
  });

  it("traduz erros de microfone e Trial para PT-BR", () => {
    expect(mensagemErroTwilio(new Error("NotAllowedError: Permission denied"))).toMatch(/microfone/i);
    expect(mensagemErroTwilio({ message: "The number is unverified. Trial accounts cannot call this number." })).toMatch(
      /Verified Caller ID/,
    );
  });

  it("expõe rótulos de estado do modal", () => {
    expect(rotuloStatusDiscador("conectando")).toBe("Conectando");
    expect(rotuloStatusDiscador("chamando")).toBe("Chamando");
    expect(rotuloStatusDiscador("em_chamada")).toBe("Em chamada");
    expect(rotuloStatusDiscador("encerrada")).toBe("Encerrada");
    expect(formatarCronometro(75)).toBe("01:15");
  });

  it("helper administrativo rejeita payload com segredo", () => {
    expect(configTelefoniaSemSegredos({ provedor: "twilio", has_auth_token: true })).toBe(true);
    expect(configTelefoniaSemSegredos({ twilio_auth_token: "nao-pode" })).toBe(false);
  });
});
