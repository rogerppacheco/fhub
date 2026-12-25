import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const chamarApiMock = vi.fn();
const refreshMock = vi.fn();
const cookiesMock = vi.fn();
const redirectMock = vi.fn();

vi.mock("next/cache", () => ({
  refresh: () => refreshMock(),
}));

vi.mock("next/headers", () => ({
  cookies: () => cookiesMock(),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirectMock(url),
}));

vi.mock("./api", () => ({
  chamarApi: (...args: unknown[]) => chamarApiMock(...args),
  mensagemDeErro: (dados: unknown) => {
    if (dados && typeof dados === "object" && "error" in dados) {
      return String((dados as { error?: unknown }).error ?? "");
    }
    return "";
  },
}));

vi.mock("@/lib/tokens", () => ({
  COOKIE_ACESSO: "fhub_access",
  urlDaApi: () => "https://api.exemplo.internal",
}));

import { GET as exportarQualidadeGet } from "@/app/t/[slug]/qualidade/exportar/route";
import {
  enviarAtrasadosCobranca,
  enviarCobrancaContrato,
} from "./acoes-qualidade";
import { obterDashboardFpdNio } from "./qualidade";
import { montarKpisQualidade } from "./qualidade-kpis";

describe("Onda 2 — Contrato de Qualidade no Next.js", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cookiesMock.mockResolvedValue({
      get: (nome: string) => (nome === "fhub_access" ? { value: "token-teste" } : undefined),
    });
  });

  it("enviarCobrancaContrato envia canal whatsapp por padrão e aceita email", async () => {
    chamarApiMock.mockResolvedValue({ ok: true, status: 200, dados: { mensagem: "OK" } });

    const fdPadrao = new FormData();
    fdPadrao.set("slug", "empresa-a");
    fdPadrao.set("contrato_id", "42");

    const resPadrao = await enviarCobrancaContrato({}, fdPadrao);
    expect(resPadrao.ok).toBe(true);
    expect(chamarApiMock).toHaveBeenCalledWith(
      "/api/qualidade/contratos/42/enviar/",
      expect.objectContaining({
        metodo: "POST",
        corpo: { canal: "whatsapp" },
        empresa: "empresa-a",
      }),
    );

    const fdEmail = new FormData();
    fdEmail.set("slug", "empresa-a");
    fdEmail.set("contrato_id", "42");
    fdEmail.set("canal", "email");

    await enviarCobrancaContrato({}, fdEmail);
    expect(chamarApiMock).toHaveBeenLastCalledWith(
      "/api/qualidade/contratos/42/enviar/",
      expect.objectContaining({
        metodo: "POST",
        corpo: { canal: "email" },
      }),
    );
  });

  it("enviarCobrancaContrato exibe mensagem do backend quando receber 403", async () => {
    chamarApiMock.mockResolvedValue({
      ok: false,
      status: 403,
      dados: { error: "Cobrança bloqueada temporariamente para Auditoria." },
    });

    const fd = new FormData();
    fd.set("slug", "empresa-a");
    fd.set("contrato_id", "42");

    const res = await enviarCobrancaContrato({}, fd);
    expect(res.ok).toBeUndefined();
    expect(res.erro).toContain("bloqueada temporariamente");
  });

  it("enviarAtrasadosCobranca usa fila 'atrasados' por padrão e rejeita fila desconhecida", async () => {
    chamarApiMock.mockResolvedValue({ ok: true, status: 202, dados: { enviados: 3 } });

    const fdPadrao = new FormData();
    fdPadrao.set("slug", "empresa-a");
    fdPadrao.set("mes", "2026-12");

    const res = await enviarAtrasadosCobranca({}, fdPadrao);
    expect(res.ok).toBe(true);
    expect(chamarApiMock).toHaveBeenCalledWith(
      "/api/qualidade/cobranca/enviar-atrasados/",
      expect.objectContaining({
        metodo: "POST",
        corpo: { mes: "2026-12", fila: "atrasados" },
      }),
    );

    const fdInvalida = new FormData();
    fdInvalida.set("slug", "empresa-a");
    fdInvalida.set("mes", "2026-12");
    fdInvalida.set("fila", "tratamento");

    const resInvalida = await enviarAtrasadosCobranca({}, fdInvalida);
    expect(resInvalida.erro).toContain("Fila de envio inválida");
  });

  it("exportar/route.ts repassa todos os filtros ativos para o backend", async () => {
    const fetchOriginal = globalThis.fetch;
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([1, 2, 3]), {
        status: 200,
        headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const req = new Request(
        "https://app.exemplo.internal/t/empresa-a/qualidade/exportar?mes=2026-12&lente=vencimento&indicador=FPD&fila=atrasados_lt60&vendedor=99&nm_seg=Varejo&status_tratamento_id=7&q=teste",
      );
      const res = await exportarQualidadeGet(req, {
        params: Promise.resolve({ slug: "empresa-a" }),
      });
      expect(res.status).toBe(200);
      expect(fetchMock).toHaveBeenCalledTimes(1);
      const urlChamada = new URL(String(fetchMock.mock.calls[0][0]));
      expect(urlChamada.searchParams.get("mes")).toBe("2026-12");
      expect(urlChamada.searchParams.get("lente")).toBe("vencimento");
      expect(urlChamada.searchParams.get("indicador")).toBe("FPD");
      expect(urlChamada.searchParams.get("fila")).toBe("atrasados_lt60");
      expect(urlChamada.searchParams.get("vendedor")).toBe("99");
      expect(urlChamada.searchParams.get("nm_seg")).toBe("Varejo");
      expect(urlChamada.searchParams.get("status_tratamento_id")).toBe("7");
      expect(urlChamada.searchParams.get("q")).toBe("teste");
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  });

  it("obterDashboardFpdNio envia ?mes= quando informado", async () => {
    chamarApiMock.mockResolvedValue({ ok: true, status: 200, dados: {} });

    await obterDashboardFpdNio("empresa-a", "2026-11");
    expect(chamarApiMock).toHaveBeenCalledWith(
      "/api/qualidade/dashboard-fpd-nio/?mes=2026-11",
      expect.objectContaining({ empresa: "empresa-a" }),
    );
  });

  it("montarKpisQualidade exibe Em atraso e Em aberto simultaneamente e respeita meta_fpd_pct da API", () => {
    const itens = montarKpisQualidade({
      meta_fpd_pct: 15,
      kpis: {
        total: 100,
        pagas: 60,
        abertas: 25,
        taxa_fpd: 13.5,
        valor_total: 15000,
      },
      filas: {
        atrasados: 15,
      },
    });

    const ids = itens.map((i) => i.id);
    expect(ids).toContain("atrasados");
    expect(ids).toContain("abertas");
    expect(itens.find((i) => i.id === "atrasados")?.rotulo).toBe("Em atraso");
    expect(itens.find((i) => i.id === "abertas")?.rotulo).toBe("Em aberto");

    // Como meta_fpd_pct=15 e taxa_fpd=13.5, não deve ficar negativo (se fosse hardcoded 11, ficaria negativo)
    expect(itens.find((i) => i.id === "taxa_fpd")?.tom).toBe("marca");

    // Se taxa_fpd ultrapassar meta_fpd_pct, fica negativo
    const itensAcima = montarKpisQualidade({
      meta_fpd_pct: 10,
      kpis: { taxa_fpd: 10.5 },
    });
    expect(itensAcima.find((i) => i.id === "taxa_fpd")?.tom).toBe("negativo");
  });
});
