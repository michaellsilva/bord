import { expect, test } from "@playwright/test";
import orchestrator from "@/tests/orchestrator";

const OCTOCAT = {
  id: 583231,
  login: "octocat",
  name: "The Octocat",
  html_url: "https://github.com/octocat",
};

test.beforeEach(async () => {
  await orchestrator.clearDatabase();
  await orchestrator.setGitHubState({
    tokens: {
      ghp_octocat: {
        user: OCTOCAT,
        scopes: "repo",
        issues: {
          assigned: [
            orchestrator.buildGitHubIssue({ title: "Corrigir o login" }),
            orchestrator.buildGitHubIssue({
              title: "Corrige o login",
              pullRequest: true,
            }),
          ],
        },
      },
    },
  });
});

test.describe("GitHub", () => {
  test("Connects an account and sees its issues and pull requests", async ({
    page,
  }) => {
    await page.goto("/connections");
    await page.getByLabel("Token de acesso pessoal").fill("ghp_octocat");
    await page.getByRole("button", { name: "Conectar", exact: true }).click();
    await expect(page.getByText("Conta octocat conectada.")).toBeVisible();

    await page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "GitHub" })
      .click();
    await expect(
      page.getByRole("link", { name: "Corrigir o login" }),
    ).toBeVisible();

    await page
      .getByRole("navigation", { name: "Tipo" })
      .getByRole("link", { name: /Pull requests/ })
      .click();
    await expect(
      page.getByRole("link", { name: "Corrige o login" }),
    ).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Corrigir o login" }),
    ).toBeHidden();
  });

  test("With a token GitHub refuses, explains the problem", async ({
    page,
  }) => {
    await page.goto("/connections");
    await page.getByLabel("Token de acesso pessoal").fill("ghp_invalido");
    await page.getByRole("button", { name: "Conectar", exact: true }).click();

    await expect(
      page.getByRole("alert").filter({ hasText: "token" }),
    ).toBeVisible();
    await expect(page.getByText("Conta octocat conectada.")).toBeHidden();
  });
});
