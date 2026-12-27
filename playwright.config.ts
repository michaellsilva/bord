import "./tests/e2e/select-suite";
import { defineConfig, devices } from "@playwright/test";
import { WEB_SERVER_URL } from "./tests/environment";

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: "tests/e2e",
  // O mesmo ambiente dos testes de integração, só que com o build de produção.
  globalSetup: "./tests/global-setup.ts",
  // Os testes dividem o mesmo banco: em paralelo, um apagaria os dados do outro.
  workers: 1,
  forbidOnly: isCI,
  reporter: isCI ? [["list"], ["github"]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: WEB_SERVER_URL,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
  },
});
