import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  anexarColetorErros,
  aplicarTema,
  fazerLogin,
  lerSeedInfo,
  type SeedInfo,
} from "./helpers";

type RotaAlvo = {
  id: string;
  caminho: (seed: SeedInfo) => string;
  publica?: boolean;
  /** Telas que receberam massa semeada e não podem renderizar estado vazio/indisponível */
  esperaDados?: {
    textosVaziosProibidos: RegExp[];
  };
};

/**
 * Todas as 40 rotas (page.tsx) mapeadas em frontend/src/app.
 */
const ROTAS_40: RotaAlvo[] = [
  { id: "raiz", caminho: () => "/" },
  { id: "login", caminho: () => "/login", publica: true },
  { id: "empresas", caminho: () => "/empresas" },
  { id: "trocar-senha", caminho: () => "/trocar-senha" },
  { id: "platform", caminho: () => "/platform" },
  { id: "platform-tenants", caminho: () => "/platform/tenants" },
  { id: "platform-billing", caminho: () => "/platform/billing" },
  { id: "platform-team", caminho: () => "/platform/team" },
  { id: "tenant-home", caminho: (s) => `/t/${s.slug}` },
  { id: "meu-plano", caminho: (s) => `/t/${s.slug}/meu-plano` },
  { id: "vendas", caminho: (s) => `/t/${s.slug}/vendas` },
  { id: "vendas-nova", caminho: (s) => `/t/${s.slug}/vendas/nova` },
  { id: "vendas-detalhe", caminho: (s) => `/t/${s.slug}/vendas/${s.venda_esteira_id}` },
  { id: "auditoria", caminho: (s) => `/t/${s.slug}/auditoria` },
  { id: "auditoria-detalhe", caminho: (s) => `/t/${s.slug}/auditoria/${s.venda_auditoria_id}` },
  { id: "esteira", caminho: (s) => `/t/${s.slug}/esteira` },
  { id: "qualidade", caminho: (s) => `/t/${s.slug}/qualidade` },
  { id: "comissao", caminho: (s) => `/t/${s.slug}/comissao` },
  { id: "funil", caminho: (s) => `/t/${s.slug}/funil` },
  { id: "clientes", caminho: (s) => `/t/${s.slug}/clientes` },
  { id: "clientes-detalhe", caminho: (s) => `/t/${s.slug}/clientes/${s.cliente_id}` },
  { id: "usuarios", caminho: (s) => `/t/${s.slug}/usuarios` },
  { id: "presenca", caminho: (s) => `/t/${s.slug}/presenca` },
  { id: "performance", caminho: (s) => `/t/${s.slug}/performance` },
  { id: "governanca", caminho: (s) => `/t/${s.slug}/governanca` },
  { id: "vertical", caminho: (s) => `/t/${s.slug}/vertical` },
  { id: "informa", caminho: (s) => `/t/${s.slug}/informa` },
  { id: "whatsapp", caminho: (s) => `/t/${s.slug}/whatsapp` },
  { id: "whatsapp-conversa", caminho: (s) => `/t/${s.slug}/whatsapp/${s.whatsapp_telefone}` },
  { id: "antecipar-instalacao", caminho: (s) => `/t/${s.slug}/antecipar-instalacao` },
  { id: "controle-tts", caminho: (s) => `/t/${s.slug}/controle-tts` },
  { id: "cadastros", caminho: (s) => `/t/${s.slug}/cadastros` },
  { id: "cadastros-planos", caminho: (s) => `/t/${s.slug}/cadastros/planos` },
  { id: "cadastros-formas", caminho: (s) => `/t/${s.slug}/cadastros/formas-de-pagamento` },
  { id: "cadastros-status", caminho: (s) => `/t/${s.slug}/cadastros/status` },
  {
    id: "boas-vindas",
    caminho: (s) => `/t/${s.slug}/boas-vindas`,
    esperaDados: {
      textosVaziosProibidos: [/nenhuma instalação|nenhum registro|nenhum retorno/i],
    },
  },
  {
    id: "conhecimento-ia",
    caminho: (s) => `/t/${s.slug}/conhecimento-ia`,
    esperaDados: {
      textosVaziosProibidos: [/nenhum documento na base/i],
    },
  },
  {
    id: "apoia",
    caminho: (s) => `/t/${s.slug}/apoia`,
    esperaDados: {
      textosVaziosProibidos: [/nenhum arquivo no apoia/i],
    },
  },
  {
    id: "importacoes",
    caminho: (s) => `/t/${s.slug}/importacoes`,
    esperaDados: {
      textosVaziosProibidos: [/nenhum log listado para este tipo/i],
    },
  },
  {
    id: "bonus-m10",
    caminho: (s) => `/t/${s.slug}/bonus-m10`,
    esperaDados: {
      textosVaziosProibidos: [/nenhum registro/i],
    },
  },
];

type AchadoRota = {
  rotaId: string;
  url: string;
  viewport: "desktop" | "mobile";
  tema: "light" | "dark";
  statusDocumento: number | null;
  urlFinal: string;
  pageErrors: string[];
  consoleErrors: string[];
  hydrationWarnings: string[];
  httpErrors: Array<{ status: number; method: string; url: string }>;
  overflowHorizontal: { scrollWidth: number; clientWidth: number } | null;
  estadoVazioInesperado: string | null;
  avisoIndisponivel: boolean;
};

const CENARIOS: Array<{
  viewport: "desktop" | "mobile";
  width: number;
  height: number;
  tema: "light" | "dark";
}> = [
  { viewport: "desktop", width: 1366, height: 768, tema: "light" },
  { viewport: "desktop", width: 1366, height: 768, tema: "dark" },
  { viewport: "mobile", width: 390, height: 844, tema: "light" },
  { viewport: "mobile", width: 390, height: 844, tema: "dark" },
];

test.describe("Crawler Caça-Bugs das 40 rotas", () => {
  test.setTimeout(600_000);

  test("varre as 40 rotas em Desktop/Mobile × Claro/Escuro e gera relatório consolidado", async ({
    browser,
  }) => {
    const seed = lerSeedInfo();
    const achados: AchadoRota[] = [];

    for (const cenario of CENARIOS) {
      const context = await browser.newContext({
        viewport: { width: cenario.width, height: cenario.height },
        locale: "pt-BR",
        timezoneId: "America/Sao_Paulo",
      });
      const page = await context.newPage();

      // Login uma vez por cenário (cookies httpOnly ficam no context)
      await fazerLogin(page);
      await aplicarTema(page, cenario.tema);

      for (const rota of ROTAS_40) {
        const caminho = rota.caminho(seed);
        const coletor = anexarColetorErros(page);
        let statusDocumento: number | null = null;

        try {
          const resp = await page.goto(caminho, {
            waitUntil: "domcontentloaded",
            timeout: 25_000,
          });
          statusDocumento = resp ? resp.status() : null;
          await page.waitForLoadState("networkidle", { timeout: 6_000 }).catch(() => {});
          // Reafirma o tema caso a rota tenha montado um novo documento
          await aplicarTema(page, cenario.tema);
          await page.waitForTimeout(150);

          const medicao = await page.evaluate(() => {
            const doc = document.documentElement;
            const texto = (document.body?.innerText || "").slice(0, 6000);
            return {
              scrollWidth: doc.scrollWidth,
              clientWidth: doc.clientWidth,
              texto,
            };
          });

          const overflowHorizontal =
            medicao.scrollWidth > medicao.clientWidth + 1
              ? { scrollWidth: medicao.scrollWidth, clientWidth: medicao.clientWidth }
              : null;

          const avisoIndisponivel =
            /serviço indisponível|não foi possível carregar|tente novamente mais tarde|internal server error/i.test(
              medicao.texto,
            );

          let estadoVazioInesperado: string | null = null;
          if (rota.esperaDados) {
            for (const regex of rota.esperaDados.textosVaziosProibidos) {
              const m = medicao.texto.match(regex);
              if (m) {
                estadoVazioInesperado = m[0];
                break;
              }
            }
          }

          const temProblema =
            (statusDocumento !== null && statusDocumento >= 400) ||
            coletor.pageErrors.length > 0 ||
            coletor.consoleErrors.length > 0 ||
            coletor.hydrationWarnings.length > 0 ||
            coletor.httpErrors.length > 0 ||
            overflowHorizontal !== null ||
            estadoVazioInesperado !== null ||
            avisoIndisponivel;

          if (temProblema) {
            achados.push({
              rotaId: rota.id,
              url: caminho,
              viewport: cenario.viewport,
              tema: cenario.tema,
              statusDocumento,
              urlFinal: page.url(),
              pageErrors: [...coletor.pageErrors],
              consoleErrors: [...coletor.consoleErrors],
              hydrationWarnings: [...coletor.hydrationWarnings],
              httpErrors: [...coletor.httpErrors],
              overflowHorizontal,
              estadoVazioInesperado,
              avisoIndisponivel,
            });
          }
        } catch (err) {
          achados.push({
            rotaId: rota.id,
            url: caminho,
            viewport: cenario.viewport,
            tema: cenario.tema,
            statusDocumento,
            urlFinal: page.url(),
            pageErrors: [
              ...coletor.pageErrors,
              `Exceção na navegação: ${err instanceof Error ? err.message : String(err)}`,
            ],
            consoleErrors: [...coletor.consoleErrors],
            hydrationWarnings: [...coletor.hydrationWarnings],
            httpErrors: [...coletor.httpErrors],
            overflowHorizontal: null,
            estadoVazioInesperado: null,
            avisoIndisponivel: false,
          });
        } finally {
          coletor.desanexar();
        }
      }

      await context.close();
    }

    const outDir = path.resolve(__dirname, "../test-results");
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(
      path.join(outDir, "crawler-achados.json"),
      JSON.stringify(
        {
          totalRotas: ROTAS_40.length,
          totalCenarios: ROTAS_40.length * CENARIOS.length,
          totalAchados: achados.length,
          achados,
        },
        null,
        2,
      ),
      "utf8",
    );

    expect(
      achados,
      `Crawler encontrou ${achados.length} ocorrência(s) em ${ROTAS_40.length * CENARIOS.length} verificações. Veja test-results/crawler-achados.json`,
    ).toEqual([]);
  });
});
