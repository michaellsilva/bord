import { beforeAll, describe, expect, test } from "vitest";
import orchestrator from "@/tests/orchestrator";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
});

function patchBoard(id: string, body: unknown) {
  return fetch(`${orchestrator.webServerUrl}/api/v1/boards/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/v1/boards/[id]", () => {
  describe("Anonymous user", () => {
    describe("Updating a board", () => {
      test("With a new name", async () => {
        const createdBoard = await orchestrator.createBoard({ name: "Antes" });

        const response = await patchBoard(createdBoard.id, { name: "Depois" });
        expect(response.status).toBe(200);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          ...createdBoard,
          name: "Depois",
          updated_at: responseBody.updated_at,
        });
        expect(Date.parse(responseBody.updated_at)).toBeGreaterThan(
          Date.parse(createdBoard.updated_at),
        );
      });

      test("With a new document, which is kept after reloading", async () => {
        const createdBoard = await orchestrator.createBoard({
          name: "Desenho",
        });
        const document = {
          elements: [
            { id: "rect-1", type: "rectangle", x: 10, y: 20, width: 100 },
            { id: "text-1", type: "text", text: "Olá, bord" },
          ],
          appState: { viewBackgroundColor: "#ffffff" },
        };

        const response = await patchBoard(createdBoard.id, { document });
        expect(response.status).toBe(200);

        const reloadResponse = await fetch(
          `${orchestrator.webServerUrl}/api/v1/boards/${createdBoard.id}`,
        );
        const reloadedBoard = await reloadResponse.json();

        expect(reloadedBoard.name).toEqual("Desenho");
        expect(reloadedBoard.document).toEqual(document);
      });
    });

    describe("Sending invalid data", () => {
      test("With neither name nor document", async () => {
        const createdBoard = await orchestrator.createBoard();

        const response = await patchBoard(createdBoard.id, {});
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "Informe o nome ou o documento do quadro para atualizar.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });

      test("With a document without the list of elements", async () => {
        const createdBoard = await orchestrator.createBoard();

        const response = await patchBoard(createdBoard.id, {
          document: { appState: {} },
        });
        expect(response.status).toBe(400);

        const responseBody = await response.json();

        expect(responseBody).toEqual({
          name: "ValidationError",
          message: "O documento do quadro precisa ter a lista de elementos.",
          action: "Ajuste os dados enviados e tente novamente.",
          status_code: 400,
        });
      });
    });

    describe("Updating a board that does not exist", () => {
      test("With a valid name", async () => {
        const response = await patchBoard(
          "01976e1c-0000-7000-8000-000000000000",
          { name: "Fantasma" },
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
