import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const cookiesMock = vi.fn();

vi.mock("next/headers", () => ({
  cookies: () => cookiesMock(),
}));

vi.mock("@/lib/tokens", () => ({
  COOKIE_ACESSO: "fhub_access",
  urlDaApi: () => "https://api.exemplo.internal",
}));

import { GET as gravacaoGet } from "@/app/t/[slug]/auditoria/ligacoes/[id]/gravacao/route";
import { GET as faturaPdfGet } from "@/app/t/[slug]/qualidade/faturas/[id]/pdf/route";
import { resolverUrlGravacaoAuditoria } from "./auditoria-modelos";

describe("Onda 2 — Proxy autenticado de gravações e PDFs no Next.js", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    cookiesMock.mockResolvedValue({
      get: (nome: string) => (nome === "fhub_access" ? { value: "jwt-teste" } : undefined),
    });
  });

  it("resolverUrlGravacaoAuditoria converte rota interna da API para Route Handler e preserva r2.dev legado", () => {
    expect(
      resolverUrlGravacaoAuditoria(
        "empresa-a",
        77,
        "/api/crm/auditoria/ligacoes/77/gravacao/",
        null,
      ),
    ).toBe("/t/empresa-a/auditoria/ligacoes/77/gravacao");

    expect(
      resolverUrlGravacaoAuditoria(
        "empresa-a",
        77,
        "fhub/emp_1/auditoria_ligacoes/venda_9/abc.mp3",
        null,
      ),
    ).toBe("/t/empresa-a/auditoria/ligacoes/77/gravacao");

    expect(
      resolverUrlGravacaoAuditoria(
        "empresa-a",
        77,
        "https://pub-legado.r2.dev/gravacao-antiga.mp3",
        null,
      ),
    ).toBe("https://pub-legado.r2.dev/gravacao-antiga.mp3");

    expect(resolverUrlGravacaoAuditoria("empresa-a", 77, null, null)).toBeNull();
  });

  it("gravacao/route.ts injeta Authorization + X-Tenant-Slug + Range e preserva 206/Content-Range", async () => {
    const fetchOriginal = globalThis.fetch;
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([0x49, 0x44, 0x33]), {
        status: 206,
        headers: {
          "content-type": "audio/mpeg",
          "content-length": "3",
          "content-range": "bytes 0-2/100",
          "accept-ranges": "bytes",
        },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const req = new Request(
        "https://app.exemplo.internal/t/empresa-a/auditoria/ligacoes/55/gravacao",
        { headers: { Range: "bytes=0-2" } },
      );
      const res = await gravacaoGet(req, {
        params: Promise.resolve({ slug: "empresa-a", id: "55" }),
      });

      expect(res.status).toBe(206);
      expect(res.headers.get("content-range")).toBe("bytes 0-2/100");
      expect(res.headers.get("accept-ranges")).toBe("bytes");
      expect(res.headers.get("content-type")).toBe("audio/mpeg");

      expect(fetchMock).toHaveBeenCalledWith(
        "https://api.exemplo.internal/api/crm/auditoria/ligacoes/55/gravacao/",
        expect.objectContaining({
          redirect: "manual",
          headers: expect.objectContaining({
            Authorization: "Bearer jwt-teste",
            "X-Tenant-Slug": "empresa-a",
            Range: "bytes=0-2",
          }),
        }),
      );
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  });

  it("gravacao/route.ts trata redirect 302 assinado e retorna erro amigável em 403", async () => {
    const fetchOriginal = globalThis.fetch;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 302,
          headers: { location: "https://account.r2.cloudflarestorage.com/fhub/emp_1/x.mp3?X-Amz-Signature=ok" },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 403 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const req1 = new Request("https://app.exemplo.internal/t/empresa-a/auditoria/ligacoes/55/gravacao");
      const res1 = await gravacaoGet(req1, {
        params: Promise.resolve({ slug: "empresa-a", id: "55" }),
      });
      expect(res1.status).toBe(302);
      expect(res1.headers.get("location")).toContain("r2.cloudflarestorage.com");

      const req2 = new Request("https://app.exemplo.internal/t/empresa-a/auditoria/ligacoes/55/gravacao");
      const res2 = await gravacaoGet(req2, {
        params: Promise.resolve({ slug: "empresa-a", id: "55" }),
      });
      expect(res2.status).toBe(403);
      const body2 = (await res2.json()) as { detail?: string };
      expect(body2.detail).toContain("Sem permissão");
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  });

  it("qualidade/faturas/[id]/pdf/route.ts injeta auth/tenant e retorna PDF ou 404 amigável", async () => {
    const fetchOriginal = globalThis.fetch;
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(new Uint8Array([0x25, 0x50, 0x44, 0x46]), {
          status: 200,
          headers: {
            "content-type": "application/pdf",
            "content-disposition": 'inline; filename="fatura_1.pdf"',
          },
        }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 404 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    try {
      const reqOk = new Request("https://app.exemplo.internal/t/empresa-a/qualidade/faturas/91/pdf?stream=1");
      const resOk = await faturaPdfGet(reqOk, {
        params: Promise.resolve({ slug: "empresa-a", id: "91" }),
      });
      expect(resOk.status).toBe(200);
      expect(resOk.headers.get("content-type")).toBe("application/pdf");
      expect(fetchMock).toHaveBeenCalledWith(
        "https://api.exemplo.internal/api/qualidade/faturas/91/pdf/?stream=1",
        expect.objectContaining({
          headers: expect.objectContaining({
            Authorization: "Bearer jwt-teste",
            "X-Tenant-Slug": "empresa-a",
          }),
        }),
      );

      const req404 = new Request("https://app.exemplo.internal/t/empresa-a/qualidade/faturas/99/pdf");
      const res404 = await faturaPdfGet(req404, {
        params: Promise.resolve({ slug: "empresa-a", id: "99" }),
      });
      expect(res404.status).toBe(404);
      const body404 = (await res404.json()) as { detail?: string };
      expect(body404.detail).toContain("PDF não disponível");
    } finally {
      globalThis.fetch = fetchOriginal;
    }
  });
});
