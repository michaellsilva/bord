import { expect, test } from "@playwright/test";
import orchestrator from "@/tests/orchestrator";

const ANA = "ana@gmail.com";

test.beforeEach(async () => {
  await orchestrator.clearDatabase();
  await orchestrator.setGoogleState({
    consentAs: ANA,
    accounts: {
      [ANA]: {
        threads: [
          {
            id: "t1",
            historyId: "1",
            messages: [
              {
                id: "t1-m1",
                from: "Bia Rocha <bia@amigos.example>",
                subject: "Convite de aniversário",
                date: "2026-12-22T10:00:00Z",
                snippet: "Vai ser no sábado",
                unread: true,
              },
            ],
          },
        ],
      },
    },
  });
});

test.describe("Gmail", () => {
  test("Goes through the Google consent and reads the inbox", async ({
    page,
  }) => {
    await page.goto("/connections");
    // O navegador vai ao Google (o serviço local), que consente e o devolve.
    await page.getByRole("link", { name: "Conectar conta do Google" }).click();
    await expect(page).toHaveURL(/\/connections/);
    await expect(
      page.getByRole("button", { name: `Desconectar ${ANA}` }),
    ).toBeVisible();

    await page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Gmail" })
      .click();
    await expect(
      page.getByRole("link", { name: /Convite de aniversário/ }),
    ).toBeVisible();
  });
});
