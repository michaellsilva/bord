import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("GET /boards/[id]", () => {
  describe("Anonymous user", () => {
    describe("Opening a board page", () => {
      test("With an existing board, renders its name", async () => {
        const createdBoard = await orchestrator.createBoard({
          name: "Mapa do projeto",
        });

        const response = await fetch(
          `${orchestrator.webServerUrl}/boards/${createdBoard.id}`,
        );
        expect(response.status).toBe(200);

        const html = await response.text();

        expect(html).toContain("Mapa do projeto</h1>");
      });

      test("With a board that does not exist, renders the not found page", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/boards/01976e1c-0000-7000-8000-000000000000`,
        );

        const html = await response.text();

        expect(html).toContain("Quadro não encontrado");
      });
    });
  });
});
