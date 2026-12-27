import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("DELETE /api/v1/boards/[id]", () => {
  describe("Anonymous user", () => {
    describe("Deleting a board", () => {
      test("With an existing id", async () => {
        const createdBoard = await orchestrator.createBoard({ name: "Velho" });

        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards/${createdBoard.id}`,
          { method: "DELETE" },
        );
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          id: createdBoard.id,
          name: "Velho",
          created_at: createdBoard.created_at,
          updated_at: createdBoard.updated_at,
        });

        const reloadResponse = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards/${createdBoard.id}`,
        );
        expect(reloadResponse.status).toBe(404);
      });

      test("With an id that does not exist", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards/01976e1c-0000-7000-8000-000000000000`,
          { method: "DELETE" },
        );
        expect(response.status).toBe(404);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "NotFoundError",
          message: "O quadro informado não foi encontrado no sistema.",
          action: "Verifique se o id do quadro está correto.",
          status_code: 404,
        });
      });
    });
  });
});
