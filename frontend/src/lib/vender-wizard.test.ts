import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { EstadoPap, WizardVender } from "@/components/assistente/wizard-vender";
import {
  etapa4Habilitada,
  podeAvancar,
  pollingDeveContinuar,
} from "./vender-wizard";

describe("wizard vender", () => {
  it("valida a navegação das 4 etapas", () => {
    expect(podeAvancar(1, { cep: "30140", numero: "10", planoId: "", formaId: "", nome: "", cpf: "", telefone: "" })).toBe(false);
    expect(podeAvancar(1, { cep: "30140071", numero: "10", planoId: "", formaId: "", nome: "", cpf: "", telefone: "" })).toBe(true);
    expect(podeAvancar(2, { cep: "30140071", numero: "10", planoId: "1", formaId: "2", nome: "", cpf: "", telefone: "" })).toBe(true);
    expect(podeAvancar(3, { cep: "30140071", numero: "10", planoId: "1", formaId: "2", nome: "Ana", cpf: "52998224725", telefone: "31999998888" })).toBe(true);
  });

  it("trava a etapa 4 antes de CONFIRMADO e com flag OFF", () => {
    expect(etapa4Habilitada("PENDENTE", true)).toBe(false);
    expect(etapa4Habilitada("CONFIRMADO", false)).toBe(false);
    expect(etapa4Habilitada("CONFIRMADO", true)).toBe(true);
    const html = renderToStaticMarkup(
      createElement(EstadoPap, {
        status: "CONFIRMADO",
        flagAtiva: false,
        statusConfirmacao: "CONFIRMADO",
      }),
    );
    expect(html).toContain("disabled");
  });

  it("mostra banner MFA e revisão manual sem retry cego", () => {
    const mfa = renderToStaticMarkup(
      createElement(EstadoPap, {
        status: "AGUARDANDO_MFA",
        etapaPap: "AGUARDANDO_MFA",
        flagAtiva: true,
        statusConfirmacao: "CONFIRMADO",
      }),
    );
    expect(mfa).toContain("Microsoft Authenticator");
    const revisao = renderToStaticMarkup(
      createElement(EstadoPap, {
        status: "ERRO",
        etapaPap: "REVISAO_MANUAL",
        flagAtiva: true,
        statusConfirmacao: "CONFIRMADO",
      }),
    );
    expect(revisao).toContain("revisão manual");
    expect(revisao).not.toContain("Tentar de novo");
  });

  it("polling para em estado terminal e com pausa", () => {
    expect(pollingDeveContinuar("PENDENTE", false)).toBe(true);
    expect(pollingDeveContinuar("CONFIRMADO", false)).toBe(true);
    expect(pollingDeveContinuar("CONCLUIDO", false)).toBe(false);
    expect(pollingDeveContinuar("EXPIRADO", false)).toBe(false);
    expect(pollingDeveContinuar("PENDENTE", true)).toBe(false);
  });

  it("wizard com flag OFF fica em modo informativo", () => {
    const html = renderToStaticMarkup(
      createElement(WizardVender, { slug: "alfa", flagAtiva: false, onFechar: () => undefined }),
    );
    expect(html).toContain("Indisponível no momento");
    expect(html).not.toContain("Disponível na Fase 2");
    expect(html).not.toContain("Enviar ao PAP");
  });
});
