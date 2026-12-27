import { describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { CardResultado } from "@/components/assistente/painel-assistente";
import { TelaConfirmacao } from "@/components/confirmacao/tela-confirmacao";
import { compartilharOuCopiar } from "./compartilhar-link";
import { qrSvgLocal } from "./qr-local";

const pendente = {
  protocolo: "CF-20261226-ABC123",
  nome_empresa: "Fase Alfa",
  resumo_exibicao: { plano: "Fibra 500", valor: "R$ 99,90", endereco_parcial: "Rua A, Centro" },
  status: "PENDENTE",
  expira_em: "2026-12-27T12:00:00Z",
};

describe("assistente fase 2", () => {
  it("card de apoia mostra o botão baixar", () => {
    const html = renderToStaticMarkup(
      createElement(CardResultado, {
        slug: "alfa",
        card: { titulo: "Apoia", arquivos: [{ id: 7, titulo: "Manual Fibra" }] },
      }),
    );
    expect(html).toContain("Baixar Manual Fibra");
  });

  it("página pública mostra pedido pendente, confirmar e recusar", () => {
    const html = renderToStaticMarkup(createElement(TelaConfirmacao, { dados: pendente }));
    expect(html).toContain("Fase Alfa");
    expect(html).toContain("CF-20261226-ABC123");
    expect(html).toContain("Confirmar pedido");
    expect(html).toContain("Recusar / Solicitar ajuste");
    expect(html).toContain("Fibra 500");
  });

  it("página pública mostra expirado e erros 409 e 410", () => {
    const expirado = renderToStaticMarkup(
      createElement(TelaConfirmacao, { dados: { ...pendente, status: "EXPIRADO" } }),
    );
    expect(expirado).toContain("Link expirado");
    const conflito = renderToStaticMarkup(
      createElement(TelaConfirmacao, { dados: pendente, erroInicial: "Este link já foi respondido." }),
    );
    expect(conflito).toContain("Este link já foi respondido.");
    const vencido = renderToStaticMarkup(
      createElement(TelaConfirmacao, { dados: pendente, erroInicial: "Este link expirou." }),
    );
    expect(vencido).toContain("Este link expirou.");
  });

  it("gera QR local em SVG", async () => {
    const svg = await qrSvgLocal("https://fhub.app.br/confirmar/exemplo");
    expect(svg).toContain("<svg");
    expect(svg).not.toContain("api.qrserver");
  });

  it("compartilhar cai para copiar quando não há navigator.share", async () => {
    const escrever = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(globalThis, "navigator", {
      configurable: true,
      value: { clipboard: { writeText: escrever } },
    });
    await expect(compartilharOuCopiar("https://fhub.app.br/confirmar/exemplo")).resolves.toBe("copiado");
    expect(escrever).toHaveBeenCalledWith("https://fhub.app.br/confirmar/exemplo");
  });
});
