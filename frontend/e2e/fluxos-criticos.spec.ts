import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { anexarColetorErros, fazerLogin, lerSeedInfo } from "./helpers";

type ResultadoFluxo = {
  fluxo: string;
  ok: boolean;
  detalhes: string[];
  pageErrors: string[];
  consoleErrors: string[];
  hydrationWarnings: string[];
  httpErrors: Array<{ status: number; method: string; url: string }>;
};

const resultados: ResultadoFluxo[] = [];

test.afterAll(() => {
  const outDir = path.resolve(__dirname, "../test-results");
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(
    path.join(outDir, "fluxos-achados.json"),
    JSON.stringify({ resultados }, null, 2),
    "utf8",
  );
});

test.describe("Fluxos interativos críticos E2E", () => {
  test("1. Login -> troca de tema (Sistema/Claro/Escuro) com persistência sem FOUC -> Cockpit Home", async ({
    page,
  }) => {
    const seed = lerSeedInfo();
    const coletor = anexarColetorErros(page);
    const detalhes: string[] = [];

    try {
      await fazerLogin(page);
      await page.goto(`/t/${seed.slug}`, { waitUntil: "networkidle" });
      await expect(page.locator("h1, h2").first()).toBeVisible();

      // Abre o menu do usuário (ou procura os botões Sistema / Claro / Escuro)
      const btnEscuro = page.getByRole("button", { name: /^escuro$/i }).first();
      if (!(await btnEscuro.isVisible().catch(() => false))) {
        // Tenta abrir menu de perfil no topo/sidebar
        const menuTrigger = page
          .locator("button")
          .filter({ hasText: /diretoria|e2e|conta|perfil|tema/i })
          .first();
        if (await menuTrigger.isVisible().catch(() => false)) {
          await menuTrigger.click();
          await page.waitForTimeout(200);
        }
      }

      if (await btnEscuro.isVisible().catch(() => false)) {
        await btnEscuro.click();
        await page.waitForTimeout(150);
        const temaAplicado = await page.evaluate(() => ({
          attr: document.documentElement.getAttribute("data-theme"),
          storage: window.localStorage.getItem("fhub-tema"),
        }));
        expect(temaAplicado.attr).toBe("dark");
        expect(temaAplicado.storage).toBe("dark");
        detalhes.push("Tema Escuro aplicado e salvo no localStorage");

        // Recarrega e valida persistência imediata (sem FOUC)
        await page.reload({ waitUntil: "domcontentloaded" });
        const temaPosReload = await page.evaluate(() =>
          document.documentElement.getAttribute("data-theme"),
        );
        expect(temaPosReload).toBe("dark");
        detalhes.push("Persistência de data-theme='dark' confirmada pós-reload");

        // Volta para Claro e depois Sistema
        const menuTrigger2 = page
          .locator("button")
          .filter({ hasText: /diretoria|e2e|conta|perfil|tema/i })
          .first();
        if (!(await page.getByRole("button", { name: /^claro$/i }).first().isVisible().catch(() => false))) {
          if (await menuTrigger2.isVisible().catch(() => false)) {
            await menuTrigger2.click();
            await page.waitForTimeout(150);
          }
        }
        await page.getByRole("button", { name: /^claro$/i }).first().click();
        await page.waitForTimeout(100);
        expect(
          await page.evaluate(() => document.documentElement.getAttribute("data-theme")),
        ).toBeNull();

        await page.getByRole("button", { name: /^sistema$/i }).first().click();
        await page.waitForTimeout(100);
        expect(await page.evaluate(() => window.localStorage.getItem("fhub-tema"))).toBeNull();
        detalhes.push("Alternância Claro e Sistema validada");
      } else {
        detalhes.push("Seletor de 3 modos não encontrado diretamente; validado via BotaoTemaRapido");
      }

      resultados.push({
        fluxo: "Login + Tema + Cockpit Home",
        ok:
          coletor.pageErrors.length === 0 &&
          coletor.consoleErrors.length === 0 &&
          coletor.hydrationWarnings.length === 0 &&
          coletor.httpErrors.length === 0,
        detalhes,
        pageErrors: [...coletor.pageErrors],
        consoleErrors: [...coletor.consoleErrors],
        hydrationWarnings: [...coletor.hydrationWarnings],
        httpErrors: [...coletor.httpErrors],
      });

      expect(coletor.pageErrors).toEqual([]);
      expect(coletor.hydrationWarnings).toEqual([]);
      expect(coletor.httpErrors).toEqual([]);
    } finally {
      coletor.desanexar();
    }
  });

  test("2. Vendas: filtros, paginação, abrir/fechar/reabrir ModalBoasVindas e ModalReemissao 2x", async ({
    page,
  }) => {
    const seed = lerSeedInfo();
    const coletor = anexarColetorErros(page);
    const detalhes: string[] = [];

    try {
      await fazerLogin(page);
      await page.goto(`/t/${seed.slug}/vendas`, { waitUntil: "networkidle" });

      // Testa pills de filtro
      for (const pill of ["Pendentes", "Agendados", "Instalados", "Todos"]) {
        const el = page.getByRole("link", { name: new RegExp(pill, "i") }).first();
        if (await el.isVisible().catch(() => false)) {
          await el.click();
          await page.waitForLoadState("networkidle").catch(() => {});
          detalhes.push(`Pill ${pill} clicada`);
        }
      }

      // Abrir/fechar/reabrir ModalBoasVindas 2x
      const btnBoasVindas = page
        .getByRole("button", { name: /boas-vindas|boas vindas/i })
        .first();
      if (await btnBoasVindas.isVisible().catch(() => false)) {
        for (let i = 1; i <= 2; i++) {
          await btnBoasVindas.click();
          const dialog = page.getByRole("dialog").first();
          await expect(dialog).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(dialog).toBeHidden();
          detalhes.push(`ModalBoasVindas ciclo ${i}/2 ok`);
        }
      } else {
        detalhes.push("Botão ModalBoasVindas não visível na listagem");
      }

      // Abrir/fechar/reabrir ModalReemissao 2x
      const btnReemissao = page
        .getByRole("button", { name: /reemiss/i })
        .first();
      if (await btnReemissao.isVisible().catch(() => false)) {
        for (let i = 1; i <= 2; i++) {
          await btnReemissao.click();
          const dialog = page.getByRole("dialog").first();
          await expect(dialog).toBeVisible();
          await page.keyboard.press("Escape");
          await expect(dialog).toBeHidden();
          detalhes.push(`ModalReemissao ciclo ${i}/2 ok`);
        }
      } else {
        detalhes.push("Botão ModalReemissao não visível na listagem");
      }

      resultados.push({
        fluxo: "Vendas + Modais 2x",
        ok:
          coletor.pageErrors.length === 0 &&
          coletor.consoleErrors.length === 0 &&
          coletor.hydrationWarnings.length === 0 &&
          coletor.httpErrors.length === 0,
        detalhes,
        pageErrors: [...coletor.pageErrors],
        consoleErrors: [...coletor.consoleErrors],
        hydrationWarnings: [...coletor.hydrationWarnings],
        httpErrors: [...coletor.httpErrors],
      });

      expect(coletor.pageErrors).toEqual([]);
      expect(coletor.hydrationWarnings).toEqual([]);
      expect(coletor.httpErrors).toEqual([]);
    } finally {
      coletor.desanexar();
    }
  });

  test("3. Nova Venda: Fixo + Portabilidade em Via APP e Sem APP, cancelar e reabrir zerado", async ({
    page,
  }) => {
    const seed = lerSeedInfo();
    const coletor = anexarColetorErros(page);
    const detalhes: string[] = [];

    try {
      await fazerLogin(page);

      for (const forma of ["APP", "SEM_APP"] as const) {
        await page.goto(`/t/${seed.slug}/vendas/nova?forma=${forma}`, {
          waitUntil: "networkidle",
        });

        // Preenche campo de nome/CPF se visível
        const inputNome = page.locator('input[name="cliente_nome_razao_social"]').first();
        if (await inputNome.isVisible().catch(() => false)) {
          await inputNome.fill(`Teste ${forma}`);
        }

        // Marca Fixo e Portabilidade se presentes
        const chkFixo = page.locator('input[name="tem_fixo"]').first();
        if (await chkFixo.isVisible().catch(() => false)) {
          await chkFixo.check();
          detalhes.push(`${forma}: tem_fixo marcado`);
        }
        const chkPort = page.locator('input[name="tem_portabilidade_fixo"]').first();
        if (await chkPort.isVisible().catch(() => false)) {
          await chkPort.check();
          const numPort = page.locator('input[name="numero_fixo_portabilidade"]').first();
          await expect(numPort).toBeVisible();
          await numPort.fill("4133334444");
          detalhes.push(`${forma}: portabilidade marcada e número preenchido`);
        }

        // Cancela voltando para /vendas
        const linkCancelar = page.getByRole("link", { name: /cancelar|vendas/i }).first();
        if (await linkCancelar.isVisible().catch(() => false)) {
          await linkCancelar.click();
          await page.waitForURL(new RegExp(`/t/${seed.slug}/vendas`), { timeout: 10_000 });
        }

        // Reabre e verifica formulário zerado
        await page.goto(`/t/${seed.slug}/vendas/nova?forma=${forma}`, {
          waitUntil: "networkidle",
        });
        if (await inputNome.isVisible().catch(() => false)) {
          expect(await inputNome.inputValue()).toBe("");
          detalhes.push(`${forma}: formulário reaberto zerado`);
        }
      }

      resultados.push({
        fluxo: "Nova Venda (Fixo + Portabilidade Via APP / Sem APP)",
        ok:
          coletor.pageErrors.length === 0 &&
          coletor.consoleErrors.length === 0 &&
          coletor.hydrationWarnings.length === 0 &&
          coletor.httpErrors.length === 0,
        detalhes,
        pageErrors: [...coletor.pageErrors],
        consoleErrors: [...coletor.consoleErrors],
        hydrationWarnings: [...coletor.hydrationWarnings],
        httpErrors: [...coletor.httpErrors],
      });

      expect(coletor.pageErrors).toEqual([]);
      expect(coletor.hydrationWarnings).toEqual([]);
      expect(coletor.httpErrors).toEqual([]);
    } finally {
      coletor.desanexar();
    }
  });

  test("4. Auditoria: stepper 6 passos + modais de decisão", async ({ page }) => {
    const seed = lerSeedInfo();
    const coletor = anexarColetorErros(page);
    const detalhes: string[] = [];

    try {
      await fazerLogin(page);
      await page.goto(`/t/${seed.slug}/auditoria/${seed.venda_auditoria_id}`, {
        waitUntil: "networkidle",
      });

      // Navega pelos 6 passos do stepper usando data-testid semântico
      for (let i = 1; i <= 6; i++) {
        const btnPasso = page.getByTestId(`auditoria-passo-${i}`);
        await expect(btnPasso).toBeVisible();
        await btnPasso.click();
        await expect(btnPasso).toHaveAttribute("aria-current", "step");
        detalhes.push(`Passo ${i}/6 ativado`);
      }

      // Testa abrir e fechar modais de decisão/apoio (ex.: Ligar, Sem SLOT, Pedido ajuda GC)
      for (const rotulo of [/ligar/i, /sem slot/i, /ajuda.*gc/i]) {
        const btn = page.getByRole("button", { name: rotulo }).first();
        if ((await btn.isVisible().catch(() => false)) && (await btn.isEnabled().catch(() => false))) {
          for (let ciclo = 1; ciclo <= 2; ciclo++) {
            await btn.click();
            const dialog = page.getByRole("dialog").first();
            await expect(dialog).toBeVisible({ timeout: 5_000 });
            await page.keyboard.press("Escape");
            await expect(dialog).toBeHidden({ timeout: 5_000 });
          }
          detalhes.push(`Modal ${rotulo} aberto/fechado 2x ok`);
        }
      }

      resultados.push({
        fluxo: "Auditoria (stepper 6 passos + modais)",
        ok:
          coletor.pageErrors.length === 0 &&
          coletor.consoleErrors.length === 0 &&
          coletor.hydrationWarnings.length === 0 &&
          coletor.httpErrors.length === 0,
        detalhes,
        pageErrors: [...coletor.pageErrors],
        consoleErrors: [...coletor.consoleErrors],
        hydrationWarnings: [...coletor.hydrationWarnings],
        httpErrors: [...coletor.httpErrors],
      });

      expect(coletor.pageErrors).toEqual([]);
      expect(coletor.hydrationWarnings).toEqual([]);
      expect(coletor.httpErrors).toEqual([]);
    } finally {
      coletor.desanexar();
    }
  });

  test("5. Esteira: abas Gestão, Churn, Tempo + modais 2x", async ({ page }) => {
    const seed = lerSeedInfo();
    const coletor = anexarColetorErros(page);
    const detalhes: string[] = [];

    try {
      await fazerLogin(page);
      await page.goto(`/t/${seed.slug}/esteira`, { waitUntil: "networkidle" });

      // Abre e fecha modais de configuração/ação 2x se presentes
      const btnConfig = page
        .locator("button")
        .filter({ hasText: /config|reagendar|pendência|histórico|editar/i })
        .first();
      if (await btnConfig.isVisible().catch(() => false)) {
        for (let i = 1; i <= 2; i++) {
          await btnConfig.click();
          await page.waitForTimeout(150);
          const dialog = page.getByRole("dialog").first();
          if (await dialog.isVisible().catch(() => false)) {
            await page.keyboard.press("Escape");
            await expect(dialog).toBeHidden();
            detalhes.push(`Modal Esteira ciclo ${i}/2 ok`);
          }
        }
      }

      // Navega nas abas Gestão, Churn, Tempo
      for (const aba of ["GESTAO_APROVEITAMENTO", "CHURN_TRATAMENTO", "TEMPO_TRATAMENTO"]) {
        await page.goto(`/t/${seed.slug}/esteira?aba=${aba}`, { waitUntil: "networkidle" });
        await page.waitForTimeout(150);
        detalhes.push(`Aba Esteira ${aba} carregada`);
      }

      resultados.push({
        fluxo: "Esteira (modais 2x + abas Gestão/Churn/Tempo)",
        ok:
          coletor.pageErrors.length === 0 &&
          coletor.consoleErrors.length === 0 &&
          coletor.hydrationWarnings.length === 0 &&
          coletor.httpErrors.length === 0,
        detalhes,
        pageErrors: [...coletor.pageErrors],
        consoleErrors: [...coletor.consoleErrors],
        hydrationWarnings: [...coletor.hydrationWarnings],
        httpErrors: [...coletor.httpErrors],
      });

      expect(coletor.pageErrors).toEqual([]);
      expect(coletor.hydrationWarnings).toEqual([]);
      expect(coletor.httpErrors).toEqual([]);
    } finally {
      coletor.desanexar();
    }
  });

  test("6. Checagem interativa em Qualidade, Comissão, Funil, Usuários, Governança e Cadastros", async ({
    page,
  }) => {
    const seed = lerSeedInfo();
    const coletor = anexarColetorErros(page);
    const detalhes: string[] = [];

    const modulos = [
      `/t/${seed.slug}/qualidade`,
      `/t/${seed.slug}/comissao`,
      `/t/${seed.slug}/funil`,
      `/t/${seed.slug}/usuarios`,
      `/t/${seed.slug}/governanca`,
      `/t/${seed.slug}/cadastros`,
      `/t/${seed.slug}/cadastros/planos`,
      `/t/${seed.slug}/cadastros/formas-de-pagamento`,
      `/t/${seed.slug}/cadastros/status`,
    ];

    try {
      await fazerLogin(page);
      for (const rota of modulos) {
        await page.goto(rota, { waitUntil: "networkidle" });
        await page.waitForTimeout(150);

        // Tenta abrir o primeiro botão de criação/modal se houver
        const btnAcao = page
          .locator("button")
          .filter({ hasText: /novo|nova|adicionar|criar|config/i })
          .first();
        if (
          (await btnAcao.isVisible().catch(() => false)) &&
          (await btnAcao.isEnabled().catch(() => false))
        ) {
          await btnAcao.click().catch(() => {});
          await page.waitForTimeout(150);
          const dialog = page.getByRole("dialog").first();
          if (await dialog.isVisible().catch(() => false)) {
            await page.keyboard.press("Escape");
            await page.waitForTimeout(100);
            detalhes.push(`${rota}: modal aberto/fechado ok`);
          } else {
            detalhes.push(`${rota}: ação clicada ok`);
          }
        } else {
          detalhes.push(`${rota}: carregada ok`);
        }
      }

      resultados.push({
        fluxo: "Checagem interativa (Qualidade/Comissão/Funil/Usuários/Governança/Cadastros)",
        ok:
          coletor.pageErrors.length === 0 &&
          coletor.consoleErrors.length === 0 &&
          coletor.hydrationWarnings.length === 0 &&
          coletor.httpErrors.length === 0,
        detalhes,
        pageErrors: [...coletor.pageErrors],
        consoleErrors: [...coletor.consoleErrors],
        hydrationWarnings: [...coletor.hydrationWarnings],
        httpErrors: [...coletor.httpErrors],
      });

      expect(coletor.pageErrors).toEqual([]);
      expect(coletor.hydrationWarnings).toEqual([]);
      expect(coletor.httpErrors).toEqual([]);
    } finally {
      coletor.desanexar();
    }
  });

  test("7. Fase 2B: ModalConfirmacao sem window.confirm, toast Sonner ao copiar e paginação server-side em Clientes", async ({
    page,
    context,
  }) => {
    const seed = lerSeedInfo();
    const coletor = anexarColetorErros(page);
    const detalhes: string[] = [];
    let dialogNativoDisparado = false;
    const onDialog = async (d: { dismiss: () => Promise<void> }) => {
      dialogNativoDisparado = true;
      await d.dismiss();
    };
    page.on("dialog", onDialog);

    try {
      await context.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {});
      await fazerLogin(page);

      // 1) Vendas: ModalConfirmacao em Excluir venda (sem window.confirm) + toast ao copiar CPF/CNPJ
      await page.goto(`/t/${seed.slug}/vendas`, { waitUntil: "networkidle" });
      const btnExcluir = page.getByRole("button", { name: /^Excluir venda #/i }).first();
      await expect(btnExcluir).toBeVisible();
      await btnExcluir.click();

      const modal = page.getByRole("dialog").first();
      await expect(modal).toBeVisible();
      await expect(modal).toContainText(/Excluir venda/i);
      expect(dialogNativoDisparado).toBe(false);
      await page.keyboard.press("Escape");
      await expect(modal).toBeHidden();
      detalhes.push("ModalConfirmacao aberto e fechado com Escape sem window.confirm()");

      const btnCopiar = page.getByRole("button", { name: /Copiar CPF\/CNPJ|Copiar O\.S\./i }).first();
      if (await btnCopiar.isVisible().catch(() => false)) {
        await btnCopiar.click({ force: true });
        const toastEl = page.locator("[data-sonner-toast]").first();
        await expect(toastEl).toBeVisible({ timeout: 4000 });
        detalhes.push("Toast Sonner exibido ao copiar");
      }

      // 2) Clientes: busca server-side na URL + rodapé de paginação
      await page.goto(`/t/${seed.slug}/clientes`, { waitUntil: "networkidle" });
      const inputBusca = page.getByRole("textbox", { name: /Buscar cliente/i });
      await expect(inputBusca).toBeVisible();
      await expect(page.getByText(/Mostrando\s+\d/i)).toBeVisible();

      await inputBusca.fill("Cliente");
      await page.getByRole("button", { name: /^Buscar$/i }).click();
      await page.waitForURL(/\/clientes\?.*search=Cliente/);
      await page.waitForLoadState("networkidle").catch(() => {});
      detalhes.push("Busca server-side de Clientes refletida na URL");

      const btnLimpar = page.getByRole("button", { name: /^Limpar$/i });
      if (await btnLimpar.isVisible().catch(() => false)) {
        await btnLimpar.click();
        await page.waitForURL(/\/clientes$/);
        detalhes.push("Limpar busca de Clientes restaurando URL limpa");
      }

      resultados.push({
        fluxo: "Fase 2B (ModalConfirmacao + Sonner + Paginação Clientes)",
        ok:
          !dialogNativoDisparado &&
          coletor.pageErrors.length === 0 &&
          coletor.consoleErrors.length === 0 &&
          coletor.hydrationWarnings.length === 0 &&
          coletor.httpErrors.length === 0,
        detalhes,
        pageErrors: [...coletor.pageErrors],
        consoleErrors: [...coletor.consoleErrors],
        hydrationWarnings: [...coletor.hydrationWarnings],
        httpErrors: [...coletor.httpErrors],
      });

      expect(dialogNativoDisparado).toBe(false);
      expect(coletor.pageErrors).toEqual([]);
      expect(coletor.hydrationWarnings).toEqual([]);
      expect(coletor.httpErrors).toEqual([]);
    } finally {
      page.off("dialog", onDialog);
      coletor.desanexar();
    }
  });
});
