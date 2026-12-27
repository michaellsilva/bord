import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

describe("GET /api/v1/boards/[id]", () => {
  describe("Anonymous user", () => {
    describe("Retrieving a board", () => {
      test("With an existing id", async () => {
        const createdBoard = await orchestrator.createBoard({ name: "Ideias" });

        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards/${createdBoard.id}`,
        );
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual(createdBoard);
      });

      test("With an id that does not exist", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards/01976e1c-0000-7000-8000-000000000000`,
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

      test("With an id that is not a UUID", async () => {
        const response = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards/nao-e-um-uuid`,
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
