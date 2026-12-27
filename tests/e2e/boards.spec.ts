import { expect, test, type Page } from "@playwright/test";
import orchestrator from "@/tests/orchestrator";

async function countSavedElements(): Promise<number> {
  const result = await orchestrator.query<{ total: number }>(
    "SELECT jsonb_array_length(document -> 'elements') AS total FROM boards;",
  );
  return result.rows[0].total;
}

async function drawRectangle(page: Page) {
  await page.getByTitle(/^Retângulo/).click();

  const box = await page.locator("canvas.interactive").boundingBox();
  if (!box) throw new Error("O quadro não apareceu na tela.");
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 160, y + 100, { steps: 5 });
  await page.mouse.up();
}

test.beforeEach(async () => {
  await orchestrator.clearDatabase();
});

test.describe("Boards", () => {
  test("Creates a board, draws on it and finds the drawing after a reload", async ({
    page,
  }) => {
    await page.goto("/boards");
    await page.getByRole("button", { name: "Novo quadro" }).click();
    await expect(page).toHaveURL(/\/boards\/[0-9a-f-]{36}$/);

    await drawRectangle(page);
    await expect.poll(countSavedElements).toBe(1);
    await expect(page.getByText("Salvo", { exact: true })).toBeVisible();

    await page.reload();

    // O desenho mora em um canvas: apagar tudo o que voltou e ver o quadro
    // salvo ficar vazio prova que o retângulo estava mesmo na tela.
    await page.getByTitle(/^Seleção/).click();
    await page.keyboard.press("Control+a");
    await page.keyboard.press("Delete");
    await expect.poll(countSavedElements).toBe(0);
  });

  test("Renames a board and then deletes it", async ({ page }) => {
    await orchestrator.createBoard({ name: "Rascunho" });
    await page.goto("/boards");

    await page
      .getByRole("button", { name: "Renomear o quadro Rascunho" })
      .click();
    await page.getByLabel("Nome do quadro").fill("Viagem de férias");
    await page.getByRole("button", { name: "Salvar" }).click();
    await expect(
      page.getByRole("link", { name: /Viagem de férias/ }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Excluir o quadro Viagem de férias" })
      .click();
    await page
      .getByRole("dialog", { name: "Excluir quadro?" })
      .getByRole("button", { name: "Excluir" })
      .click();
    await expect(page.getByText("Nenhum quadro ainda.")).toBeVisible();
  });
});
