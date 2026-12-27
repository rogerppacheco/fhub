import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { BannerMfa, PainelAssistente } from "@/components/assistente/painel-assistente";
import {
  type ComandoCatalogo,
  jobEncerrado,
  mensagemAmigavel,
  novaChaveConsulta,
  tetoPollingMs,
  TETO_POLLING_PAP_MS,
} from "./assistente";

const catalogo: ComandoCatalogo[] = [
  {
    codigo: "STATUS",
    titulo: "Status",
    categoria: "Consultas",
    placeholder_input: "O.S.",
    exige_input: "os",
    modo: "SYNC",
    status: "ativo",
    descricao: "Status local",
  },
  {
    codigo: "PEDIDO",
    titulo: "Pedido",
    categoria: "Vendas/Operação",
    placeholder_input: "O.S.",
    exige_input: "os",
    modo: "SYNC",
    status: "ativo",
    descricao: "Pedido local",
  },
  {
    codigo: "CREDITO",
    titulo: "Crédito",
    categoria: "Vendas/Operação",
    placeholder_input: "CPF",
    exige_input: "cpf",
    modo: "ASYNC",
    status: "em_breve",
    descricao: "Análise de crédito no PAP.",
  },
];

describe("assistente fase 2d", () => {
  it("mostra ao vivo em breve com a flag desligada", () => {
    const html = renderToStaticMarkup(createElement(PainelAssistente, { slug: "alfa", catalogoInicial: catalogo }));
    expect(html).toContain("Ao vivo em breve");
    expect(html).not.toContain("Consultar ao vivo no PAP");
    expect(html).toContain("Em breve");
  });

  it("mostra consultar ao vivo e crédito liberado com a flag ligada", () => {
    const ligado = catalogo.map((item) =>
      item.codigo === "CREDITO" ? { ...item, status: "ativo" as const, descricao: "Análise de crédito ao vivo no PAP." } : item,
    );
    const html = renderToStaticMarkup(
      createElement(PainelAssistente, { slug: "alfa", catalogoInicial: ligado, consultasPapInicial: true }),
    );
    expect(html).toContain("Consultar ao vivo no PAP");
    expect(html).not.toContain("Ao vivo em breve");
    expect(html).toContain("Análise de crédito ao vivo no PAP.");
  });

  it("gera chave de consulta por clique", () => {
    const primeira = novaChaveConsulta();
    const segunda = novaChaveConsulta();
    expect(primeira).not.toBe(segunda);
    expect(primeira.length).toBeGreaterThan(8);
  });

  it("banner de MFA mostra a contagem", () => {
    const html = renderToStaticMarkup(
      createElement(BannerMfa, { expiraEm: new Date(Date.now() + 120_000).toISOString() }),
    );
    expect(html).toContain("Aguardando aprovação no Microsoft Authenticator");
    expect(html).toMatch(/Tempo restante: \d+s/);
  });

  it("polling do PAP usa teto de 180s e para no estado terminal", () => {
    expect(tetoPollingMs("STATUS_ONLINE")).toBe(TETO_POLLING_PAP_MS);
    expect(tetoPollingMs("DFV")).toBe(90_000);
    const deveConsultar = (pausado: boolean, status: string) => !pausado && !jobEncerrado(status);
    expect(deveConsultar(true, "PENDENTE")).toBe(false);
    expect(deveConsultar(false, "EM_EXECUCAO")).toBe(true);
    expect(deveConsultar(false, "CONCLUIDO")).toBe(false);
  });

  it("trata 403 e 429 sem vazar detalhe interno", () => {
    expect(mensagemAmigavel(403)).toMatch(/permissão/i);
    expect(mensagemAmigavel(429)).toMatch(/andamento/i);
    expect(mensagemAmigavel(429)).not.toMatch(/traceback|token|cpf/i);
  });
});
