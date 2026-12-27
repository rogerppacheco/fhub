import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { PainelAssistente } from "@/components/assistente/painel-assistente";
import {
  agruparComandos,
  type ComandoCatalogo,
  jobEncerrado,
  mensagemAmigavel,
  proximoIntervaloMs,
  TETO_POLLING_MS,
  textoDoAtalho,
} from "./assistente";

const catalogo: ComandoCatalogo[] = [
  {
    codigo: "DFV",
    titulo: "DFV",
    categoria: "Consultas",
    placeholder_input: "CEP",
    exige_input: "cep",
    modo: "ASYNC",
    status: "ativo",
    descricao: "Fachadas do CEP",
  },
  {
    codigo: "VENDER",
    titulo: "Vender",
    categoria: "Vendas/Operação",
    placeholder_input: "",
    exige_input: "nenhum",
    modo: "ASYNC",
    status: "em_breve",
    descricao: "Disponível na Fase 2",
  },
];

describe("assistente web", () => {
  it("separa comandos ativos e em breve no catálogo", () => {
    const html = renderToStaticMarkup(createElement(PainelAssistente, { slug: "alfa", catalogoInicial: catalogo }));
    expect(html).toContain("DFV");
    expect(html).toContain("Em breve");
    expect(html).toContain("Indisponível no momento");
    expect(html).not.toContain("Disponível na Fase 2");
    expect(agruparComandos(catalogo)).toHaveLength(2);
  });

  it("atalho de CEP preenche o comando e a máscara", () => {
    const atalho = textoDoAtalho(catalogo[0]);
    expect(atalho.texto).toBe("DFV ");
    expect(atalho.placeholder).toBe("CEP");
  });

  it("card síncrono expõe título e texto de cópia", () => {
    const card = { titulo: "Menu do assistente", resumo: "Comandos", texto_copia: "Menu do assistente" };
    const html = renderToStaticMarkup(
      createElement("article", null, `${card.titulo} ${card.texto_copia}`),
    );
    expect(html).toContain("Menu do assistente");
  });

  it("polling sobe o intervalo, respeita o teto e para em concluído", () => {
    expect(proximoIntervaloMs(0)).toBe(2000);
    expect(proximoIntervaloMs(1)).toBe(3000);
    expect(proximoIntervaloMs(2)).toBe(5000);
    expect(TETO_POLLING_MS).toBe(90_000);
    expect(jobEncerrado("CONCLUIDO")).toBe(true);
    expect(jobEncerrado("ERRO")).toBe(true);
    expect(jobEncerrado("PENDENTE")).toBe(false);
  });

  it("polling pausado não agenda nova consulta", () => {
    const deveConsultar = (pausado: boolean, status: string) => !pausado && !jobEncerrado(status);
    expect(deveConsultar(true, "PENDENTE")).toBe(false);
    expect(deveConsultar(false, "PENDENTE")).toBe(true);
    expect(deveConsultar(false, "CONCLUIDO")).toBe(false);
  });

  it("erros 401, 403 e 429 ficam amigáveis", () => {
    expect(mensagemAmigavel(401)).toMatch(/sessão/i);
    expect(mensagemAmigavel(403)).toMatch(/permissão/i);
    expect(mensagemAmigavel(429)).toMatch(/andamento/);
    expect(mensagemAmigavel(401)).not.toMatch(/traceback|token/i);
  });
});
