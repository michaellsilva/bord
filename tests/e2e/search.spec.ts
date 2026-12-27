import { expect, test } from "@playwright/test";
import orchestrator from "@/tests/orchestrator";

test.beforeEach(async () => {
  await orchestrator.clearDatabase();
});

test.describe("Global search", () => {
  test("Opens with Ctrl+K and takes the user to a board", async ({ page }) => {
    const board = await orchestrator.createBoard({ name: "Mapa da reforma" });
    await orchestrator.createBoard({ name: "Lista de compras" });

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Início" })).toBeVisible();
    await page.keyboard.press("Control+k");
    await page.getByRole("combobox").fill("reforma");
    await expect(page.getByRole("option")).toHaveText([/Mapa da reforma/]);

    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(`/boards/${board.id}`);
    await expect(
      page.getByRole("heading", { name: "Mapa da reforma" }),
    ).toBeVisible();
  });
});
