import fs from "node:fs";
import path from "node:path";
import type { Page, Response } from "@playwright/test";

export type SeedInfo = {
  slug: string;
  venda_auditoria_id: number;
  venda_esteira_id: number;
  venda_instalada_id: number;
  cliente_id: number;
  whatsapp_telefone: string;
};

export const CREDENCIAIS_DIRETORIA = {
  usuario: process.env.E2E_USER_DIRETORIA || "e2e_diretoria",
  senha: process.env.E2E_PASS_DIRETORIA || "E2eFhub!2026",
};

export const CREDENCIAIS_VENDEDOR = {
  usuario: process.env.E2E_USER_VENDEDOR || "e2e_vendedor",
  senha: process.env.E2E_PASS_VENDEDOR || "E2eFhub!2026",
};

export function lerSeedInfo(): SeedInfo {
  const arquivo = path.resolve(__dirname, "seed-info.json");
  if (fs.existsSync(arquivo)) {
    return JSON.parse(fs.readFileSync(arquivo, "utf8")) as SeedInfo;
  }
  return {
    slug: "matriz",
    venda_auditoria_id: 1,
    venda_esteira_id: 2,
    venda_instalada_id: 4,
    cliente_id: 1,
    whatsapp_telefone: "5541999990001",
  };
}

export type ColetorErros = {
  pageErrors: string[];
  consoleErrors: string[];
  hydrationWarnings: string[];
  httpErrors: Array<{ status: number; method: string; url: string }>;
  desanexar: () => void;
};

const REGEX_HIDRATACAO =
  /hydration|hydrated|did not match|server rendered html|tree hydrated/i;

export function anexarColetorErros(page: Page): ColetorErros {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const hydrationWarnings: string[] = [];
  const httpErrors: Array<{ status: number; method: string; url: string }> = [];

  const onPageError = (err: Error) => {
    pageErrors.push(err.message || String(err));
  };

  const onConsole = (msg: { type: () => string; text: () => string }) => {
    const texto = msg.text();
    const tipo = msg.type();
    if (REGEX_HIDRATACAO.test(texto)) {
      hydrationWarnings.push(`[${tipo}] ${texto}`);
    } else if (tipo === "error") {
      consoleErrors.push(texto);
    }
  };

  const onResponse = (res: Response) => {
    const status = res.status();
    if (status >= 400) {
      const url = res.url();
      // Ignora favicon / source maps caso existam
      if (url.endsWith("/favicon.ico")) return;
      httpErrors.push({
        status,
        method: res.request().method(),
        url,
      });
    }
  };

  page.on("pageerror", onPageError);
  page.on("console", onConsole);
  page.on("response", onResponse);

  return {
    pageErrors,
    consoleErrors,
    hydrationWarnings,
    httpErrors,
    desanexar: () => {
      page.off("pageerror", onPageError);
      page.off("console", onConsole);
      page.off("response", onResponse);
    },
  };
}

export async function fazerLogin(
  page: Page,
  credenciais = CREDENCIAIS_DIRETORIA,
): Promise<void> {
  await page.goto("/login", { waitUntil: "domcontentloaded" });
  await page.fill("#usuario", credenciais.usuario);
  await page.fill("#senha", credenciais.senha);
  await Promise.all([
    page.waitForURL((url) => !url.pathname.startsWith("/login"), {
      timeout: 20_000,
    }),
    page.click('button[type="submit"]'),
  ]);
  await page.waitForLoadState("networkidle").catch(() => {});
}

export async function aplicarTema(
  page: Page,
  tema: "light" | "dark",
): Promise<void> {
  await page.evaluate((t) => {
    window.localStorage.setItem("fhub-tema", t);
    if (t === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  }, tema);
}
