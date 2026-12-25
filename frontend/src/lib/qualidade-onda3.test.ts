import { describe, expect, it } from "vitest";

import {
  montarKpisQualidade,
  ROTULO_FAIXA_D10_15,
  rotuloBonusM10,
  rotuloLinhaFaixaNio,
  textoBadgeNaoVinculadas,
  valorCelulaDashboardNio,
} from "./qualidade-kpis";

describe("qualidade onda 3", () => {
  it("expõe faixa 0 a 15 dias e os 3 estados de bônus", () => {
    expect(ROTULO_FAIXA_D10_15).toBe("0 a 15 dias");
    expect(rotuloBonusM10("CONFIRMADO")).toBe("Confirmado");
    expect(rotuloBonusM10("POTENCIAL")).toBe("Potencial");
    expect(rotuloBonusM10("NAO_ELEGIVEL")).toBe("Não elegível");
    expect(rotuloLinhaFaixaNio("d10_15", "10 a 15 dias")).toBe("0 a 15 dias");
    expect(
      valorCelulaDashboardNio(
        { faixas: { d10_15: 4 } },
        { chave: "d10_15", tipo: "faixa" },
      ),
    ).toBe("4");
  });

  it("mostra badge de não vinculadas e separa FPD de em aberto", () => {
    expect(
      textoBadgeNaoVinculadas({
        linhas_nao_vinculadas_crm: 12,
        linhas_vinculadas_crm: 8,
        total_planilha: 20,
      }),
    ).toBe("Não vinculadas ao CRM: 12");

    const itens = montarKpisQualidade({
      meta_fpd_pct: 11,
      kpis: {
        total: 10,
        pagas: 2,
        acordo_ajuste: 1,
        cancelada_inadimplencia: 1,
        abertas: 7,
        pct_em_aberto: 70,
        taxa_fpd: 25,
        valor_real: 100,
        valor_estimado_plano: 50,
      },
    });
    const ids = itens.map((i) => i.id);
    expect(itens.find((i) => i.id === "pagas")?.valor).toBe(1);
    expect(ids).toContain("acordo_ajuste");
    expect(ids).toContain("cancelada_inadimplencia");
    expect(itens.find((i) => i.id === "abertas")?.rotulo).toContain("Em aberto");
    expect(itens.find((i) => i.id === "taxa_fpd")?.tom).toBe("negativo");
    expect(itens.find((i) => i.id === "valor_estimado")?.rotulo).toBe("Estimado");
  });
});
