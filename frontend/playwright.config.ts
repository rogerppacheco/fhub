import path from "node:path";
import { defineConfig } from "@playwright/test";

const BACKEND_PORT = Number(process.env.E2E_BACKEND_PORT || 8100);
const FRONTEND_PORT = Number(process.env.E2E_FRONTEND_PORT || 3100);
const BACKEND_URL = `http://127.0.0.1:${BACKEND_PORT}`;
const FRONTEND_URL = `http://127.0.0.1:${FRONTEND_PORT}`;

const backendDir = path.resolve(__dirname, "../backend");

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/playwright-report.json" }],
  ],
  use: {
    baseURL: FRONTEND_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
  },
  webServer: [
    {
      command: `python manage.py runserver 127.0.0.1:${BACKEND_PORT} --noreload --settings=gestao_equipes.settings_e2e`,
      cwd: backendDir,
      url: `${BACKEND_URL}/health/`,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
      env: {
        ...process.env,
        DJANGO_SETTINGS_MODULE: "gestao_equipes.settings_e2e",
      },
    },
    {
      command: `npx next dev -p ${FRONTEND_PORT} -H 127.0.0.1`,
      cwd: __dirname,
      url: `${FRONTEND_URL}/login`,
      reuseExistingServer: !process.env.CI,
      timeout: 90_000,
      env: {
        ...process.env,
        FHUB_API_URL: BACKEND_URL,
        NEXT_PUBLIC_API_URL: BACKEND_URL,
      },
    },
  ],
});
